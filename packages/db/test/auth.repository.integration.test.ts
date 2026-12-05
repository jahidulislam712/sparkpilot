import { createHash, randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createAuthRepository,
  createDatabaseClient,
  DuplicateEmailError,
  InvalidPasswordResetTokenError,
  type RegisterAccountInput,
} from "../src/index.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const created: Array<{ email: string; organizationSlug: string }> = [];

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for database integration tests");
  }
  return database;
}

function createInput(suffix: string): RegisterAccountInput {
  return {
    email: `registration-${suffix}@example.test`,
    name: "Registration Test",
    passwordHash: "$argon2id$test-hash",
    organizationName: "Registration Test Organization",
    organizationSlug: `registration-test-${suffix}`,
    emailVerificationTokenHash: `verification-${suffix}`,
    emailVerificationExpiresAt: new Date(Date.now() + 60_000),
  };
}

async function removeCreatedRecords(): Promise<void> {
  const db = database;
  if (!db) {
    return;
  }
  const records = created.splice(0);
  for (const email of new Set(records.map((record) => record.email))) {
    await db.orm.public.User.where({ email }).deleteAll();
  }
  for (const slug of new Set(records.map((record) => record.organizationSlug))) {
    await db.orm.public.Organization.where({ slug }).deleteAll();
  }
}

afterEach(removeCreatedRecords);
afterAll(async () => database?.close());

describe.skipIf(!databaseUrl)("account registration transactions", () => {
  it("creates a user, organization, and owner membership", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);

    const account = await createAuthRepository(db).register(input);
    const memberships = await db.orm.public.Membership.where({
      userId: account.user.id,
      organizationId: account.organization.id,
    }).all();

    expect(account.user.email).toBe(input.email);
    expect(account.organization.slug).toBe(input.organizationSlug);
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.role).toBe("OWNER");
  });

  it("rejects duplicate emails without creating another account", async () => {
    const db = getTestDatabase();
    const suffix = randomUUID();
    const first = createInput(`${suffix}-first`);
    const duplicate = { ...createInput(`${suffix}-second`), email: first.email };
    created.push(first, duplicate);

    await createAuthRepository(db).register(first);

    await expect(createAuthRepository(db).register(duplicate)).rejects.toBeInstanceOf(
      DuplicateEmailError,
    );

    const users = await db.orm.public.User.where({ email: first.email }).all();
    const organizations = await db.orm.public.Organization.where({
      slug: duplicate.organizationSlug,
    }).all();
    expect(users).toHaveLength(1);
    expect(organizations).toHaveLength(0);
  });

  it("rolls back user creation when organization creation fails", async () => {
    const db = getTestDatabase();
    const suffix = randomUUID();
    const blocker = createInput(`${suffix}-blocker`);
    const candidate = {
      ...createInput(`${suffix}-candidate`),
      organizationSlug: blocker.organizationSlug,
    };
    created.push(blocker, candidate);

    await db.orm.public.Organization.create({
      name: blocker.organizationName,
      slug: blocker.organizationSlug,
    });

    await expect(createAuthRepository(db).register(candidate)).rejects.toThrow();

    const users = await db.orm.public.User.where({ email: candidate.email }).all();
    expect(users).toHaveLength(0);
  });

  it("rotates refresh tokens and revokes reused token families", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);

    const familyId = randomUUID();
    const firstTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const replacementTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const secondReplacementHash = createHash("sha256").update(randomUUID()).digest("hex");
    const expiresAt = new Date(Date.now() + 60_000);

    expect(
      await repository.createLoginSession({
        userId: account.user.id,
        familyId,
        tokenHash: firstTokenHash,
        expiresAt,
      }),
    ).toBe(false);

    await db.orm.public.User.whereUnique({ id: account.user.id }).update({
      emailVerifiedAt: new Date(),
    });

    expect(
      await repository.createLoginSession({
        userId: account.user.id,
        familyId,
        tokenHash: firstTokenHash,
        expiresAt,
      }),
    ).toBe(true);

    expect(
      await repository.rotateRefreshToken({
        tokenHash: firstTokenHash,
        replacementTokenHash,
        replacementExpiresAt: expiresAt,
      }),
    ).toEqual({ status: "rotated", userId: account.user.id });

    expect(
      await repository.rotateRefreshToken({
        tokenHash: firstTokenHash,
        replacementTokenHash: secondReplacementHash,
        replacementExpiresAt: expiresAt,
      }),
    ).toEqual({ status: "reused" });

    const user = await db.orm.public.User.whereUnique({ id: account.user.id })
      .select("lastLoginAt")
      .first();
    expect(user?.lastLoginAt).toBeInstanceOf(Date);
    const activeFamilyTokens = await db.orm.public.RefreshToken.where({
      familyId,
      revokedAt: null,
    }).all();
    expect(activeFamilyTokens).toHaveLength(0);
  });

  it("revokes one session family or all user sessions and blocks further refresh", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);
    await db.orm.public.User.whereUnique({ id: account.user.id }).update({
      emailVerifiedAt: new Date(),
    });

    const expiresAt = new Date(Date.now() + 60_000);
    const sessions = [
      {
        familyId: randomUUID(),
        tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
      },
      {
        familyId: randomUUID(),
        tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
      },
      {
        familyId: randomUUID(),
        tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
      },
    ];
    for (const session of sessions) {
      expect(
        await repository.createLoginSession({
          userId: account.user.id,
          ...session,
          expiresAt,
        }),
      ).toBe(true);
    }

    await repository.revokeRefreshTokenFamily(sessions[0]!.tokenHash);
    await repository.revokeAllRefreshTokens(sessions[1]!.tokenHash);

    for (const session of sessions) {
      expect(
        await repository.rotateRefreshToken({
          tokenHash: session.tokenHash,
          replacementTokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
          replacementExpiresAt: expiresAt,
        }),
      ).toEqual({ status: "invalid" });
    }
  });

  it("consumes password reset tokens atomically and revokes refresh sessions", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);
    const tokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const refreshTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const expiresAt = new Date(Date.now() + 60_000);

    expect(
      await repository.createPasswordResetToken({
        email: input.email,
        tokenHash,
        expiresAt,
      }),
    ).toBe(true);
    await db.orm.public.User.whereUnique({ id: account.user.id }).update({
      emailVerifiedAt: new Date(),
    });
    expect(
      await repository.createLoginSession({
        userId: account.user.id,
        familyId: randomUUID(),
        tokenHash: refreshTokenHash,
        expiresAt,
      }),
    ).toBe(true);

    await repository.consumePasswordResetToken({
      tokenHash,
      passwordHash: "updated-password-hash",
    });

    const user = await db.orm.public.User.whereUnique({ id: account.user.id })
      .select("passwordHash")
      .first();
    const resetToken = await db.orm.public.EmailToken.whereUnique({ tokenHash })
      .select("type", "usedAt")
      .first();
    const activeRefreshTokens = await db.orm.public.RefreshToken.where({
      userId: account.user.id,
      revokedAt: null,
    }).all();

    expect(user?.passwordHash).toBe("updated-password-hash");
    expect(resetToken).toMatchObject({ type: "RESET_PASSWORD", usedAt: expect.any(Date) });
    expect(activeRefreshTokens).toHaveLength(0);
    expect(
      await repository.rotateRefreshToken({
        tokenHash: refreshTokenHash,
        replacementTokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
        replacementExpiresAt: expiresAt,
      }),
    ).toEqual({ status: "invalid" });
    await expect(
      repository.consumePasswordResetToken({
        tokenHash,
        passwordHash: "another-password-hash",
      }),
    ).rejects.toBeInstanceOf(InvalidPasswordResetTokenError);

    const expiredTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    expect(
      await repository.createPasswordResetToken({
        email: input.email,
        tokenHash: expiredTokenHash,
        expiresAt: new Date(Date.now() - 1),
      }),
    ).toBe(true);
    await expect(
      repository.consumePasswordResetToken({
        tokenHash: expiredTokenHash,
        passwordHash: "expired-token-password-hash",
      }),
    ).rejects.toBeInstanceOf(InvalidPasswordResetTokenError);
  });

  it("updates profiles and changes passwords atomically with refresh revocation", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);
    const originalPasswordHash = "$argon2id$original-password-hash";
    await db.orm.public.User.whereUnique({ id: account.user.id }).update({
      passwordHash: originalPasswordHash,
      emailVerifiedAt: new Date(),
    });

    expect(await repository.findUserById(account.user.id)).toMatchObject({
      id: account.user.id,
      email: input.email,
      passwordHash: originalPasswordHash,
    });
    await expect(repository.updateUserName(account.user.id, "Updated Name")).resolves.toEqual({
      id: account.user.id,
      email: input.email,
      name: "Updated Name",
    });

    const refreshTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const expiresAt = new Date(Date.now() + 60_000);
    expect(
      await repository.createLoginSession({
        userId: account.user.id,
        familyId: randomUUID(),
        tokenHash: refreshTokenHash,
        expiresAt,
      }),
    ).toBe(true);

    await expect(
      repository.updatePasswordHashIfUnchanged({
        userId: account.user.id,
        expectedPasswordHash: "stale-password-hash",
        passwordHash: "must-not-be-saved",
      }),
    ).resolves.toBe(false);
    await expect(
      repository.updatePasswordHashIfUnchanged({
        userId: account.user.id,
        expectedPasswordHash: originalPasswordHash,
        passwordHash: "updated-password-hash",
      }),
    ).resolves.toBe(true);

    const user = await db.orm.public.User.whereUnique({ id: account.user.id })
      .select("passwordHash")
      .first();
    const activeRefreshTokens = await db.orm.public.RefreshToken.where({
      userId: account.user.id,
      revokedAt: null,
    }).all();
    expect(user?.passwordHash).toBe("updated-password-hash");
    expect(activeRefreshTokens).toHaveLength(0);
  });
});
