import { createHash, randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createAuthRepository,
  createDatabaseClient,
  DuplicateEmailError,
  ExpiredEmailVerificationTokenError,
  InvalidPasswordResetTokenError,
  type RegisterAccountInput,
} from "../src/index.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const created: Array<{ email: string }> = [];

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
}

afterEach(removeCreatedRecords);
afterAll(async () => database?.close());

describe.skipIf(!databaseUrl)("account registration transactions", () => {
  it("creates exactly one user and no organization or membership", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);

    const account = await createAuthRepository(db).register(input);
    const users = await db.orm.public.User.where({ email: input.email }).all();
    const organizations = await db.orm.public.Organization.where({
      name: "Registration Test Organization",
    }).all();
    const memberships = await db.orm.public.Membership.where({ userId: account.user.id }).all();

    expect(users).toHaveLength(1);
    expect(organizations).toHaveLength(0);
    expect(memberships).toHaveLength(0);
    expect(account).toEqual({
      user: { id: account.user.id, email: input.email, name: input.name },
    });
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
    const organizations = await db.orm.public.Organization.where({}).all();
    expect(users).toHaveLength(1);
    expect(organizations.length).toBeGreaterThanOrEqual(0);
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
    ).toEqual({ status: "rotated", userId: account.user.id, familyId });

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

    expect(await repository.findActiveSessionByFamilyId(sessions[0]!.familyId)).toEqual({
      userId: account.user.id,
      disabledAt: null,
    });
    await repository.revokeRefreshTokenFamily(sessions[0]!.tokenHash);
    await repository.revokeAllRefreshTokens(sessions[1]!.tokenHash);

    expect(await repository.findActiveSessionByFamilyId(sessions[0]!.familyId)).toBeNull();
    expect(await repository.findActiveSessionByFamilyId(sessions[1]!.familyId)).toBeNull();

    const freshSession = {
      familyId: randomUUID(),
      tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
    };
    expect(
      await repository.createLoginSession({
        userId: account.user.id,
        ...freshSession,
        expiresAt,
      }),
    ).toBe(true);
    expect(await repository.findActiveSessionByFamilyId(freshSession.familyId)).toEqual({
      userId: account.user.id,
      disabledAt: null,
    });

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

  it("returns disabled-user state for an otherwise active session", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);
    await db.orm.public.User.whereUnique({ id: account.user.id }).update({
      emailVerifiedAt: new Date(),
    });
    const familyId = randomUUID();
    expect(
      await repository.createLoginSession({
        userId: account.user.id,
        familyId,
        tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).toBe(true);

    const disabledAt = new Date();
    await db.orm.public.User.whereUnique({ id: account.user.id }).update({ disabledAt });

    expect(await repository.findActiveSessionByFamilyId(familyId)).toEqual({
      userId: account.user.id,
      disabledAt,
    });
  });

  it("consumes password reset tokens atomically and revokes refresh sessions", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);
    const tokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const refreshTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const familyId = randomUUID();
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
        familyId,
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
    expect(await repository.findActiveSessionByFamilyId(familyId)).toBeNull();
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

  it("serializes concurrent password reset, refresh rotation, and session revocation", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);
    const expiresAt = new Date(Date.now() + 60_000);
    const resetTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const refreshTokens = Array.from({ length: 3 }, () =>
      createHash("sha256").update(randomUUID()).digest("hex"),
    );

    await db.orm.public.User.whereUnique({ id: account.user.id }).update({
      emailVerifiedAt: new Date(),
    });
    for (const tokenHash of refreshTokens) {
      expect(
        await repository.createLoginSession({
          userId: account.user.id,
          familyId: randomUUID(),
          tokenHash,
          expiresAt,
        }),
      ).toBe(true);
    }
    expect(
      await repository.createPasswordResetToken({
        email: input.email,
        tokenHash: resetTokenHash,
        expiresAt,
      }),
    ).toBe(true);

    const results = await Promise.allSettled([
      repository.consumePasswordResetToken({
        tokenHash: resetTokenHash,
        passwordHash: "concurrently-reset-password",
      }),
      repository.rotateRefreshToken({
        tokenHash: refreshTokens[0]!,
        replacementTokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
        replacementExpiresAt: expiresAt,
      }),
      repository.revokeRefreshTokenFamily(refreshTokens[1]!),
      repository.revokeAllRefreshTokens(refreshTokens[2]!),
    ]);

    expect(results).toEqual([
      expect.objectContaining({ status: "fulfilled" }),
      expect.objectContaining({ status: "fulfilled" }),
      expect.objectContaining({ status: "fulfilled" }),
      expect.objectContaining({ status: "fulfilled" }),
    ]);
    const user = await db.orm.public.User.whereUnique({ id: account.user.id })
      .select("passwordHash")
      .first();
    const token = await db.orm.public.EmailToken.whereUnique({ tokenHash: resetTokenHash })
      .select("usedAt")
      .first();
    const activeTokens = await db.orm.public.RefreshToken.where({
      userId: account.user.id,
      revokedAt: null,
    }).all();
    expect(user?.passwordHash).toBe("concurrently-reset-password");
    expect(token?.usedAt).toBeInstanceOf(Date);
    expect(activeTokens).toHaveLength(0);
  });

  it("replaces verification tokens with cooldown and daily limits", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const repository = createAuthRepository(db);
    const account = await repository.register(input);
    const now = new Date();

    const firstHash = createHash("sha256").update(randomUUID()).digest("hex");
    await expect(
      repository.replaceEmailVerificationToken({
        userId: account.user.id,
        tokenHash: firstHash,
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        now,
        minIntervalSeconds: 60,
      }),
    ).resolves.toBe(true);

    await expect(
      repository.replaceEmailVerificationToken({
        userId: account.user.id,
        tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        now: new Date(now.getTime() + 30_000),
        minIntervalSeconds: 60,
      }),
    ).resolves.toBe(false);

    let requestTime = new Date(now.getTime() + 61_000);
    for (let sent = 2; sent <= 5; sent += 1) {
      await expect(
        repository.replaceEmailVerificationToken({
          userId: account.user.id,
          tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
          expiresAt: new Date(requestTime.getTime() + 24 * 60 * 60 * 1000),
          now: requestTime,
          minIntervalSeconds: 60,
        }),
      ).resolves.toBe(true);
      requestTime = new Date(requestTime.getTime() + 61_000);
    }

    await expect(
      db.orm.public.EmailToken.whereUnique({ tokenHash: firstHash }).first(),
    ).resolves.toBeNull();

    await expect(
      repository.replaceEmailVerificationToken({
        userId: account.user.id,
        tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
        expiresAt: new Date(requestTime.getTime() + 24 * 60 * 60 * 1000),
        now: requestTime,
        minIntervalSeconds: 60,
      }),
    ).resolves.toBe(false);

    const expiredHash = createHash("sha256").update(randomUUID()).digest("hex");
    await db.orm.public.EmailToken.create({
      userId: account.user.id,
      type: "VERIFY_EMAIL",
      tokenHash: expiredHash,
      expiresAt: new Date(now.getTime() - 1),
    });
    await expect(repository.consumeEmailVerificationToken(expiredHash)).rejects.toBeInstanceOf(
      ExpiredEmailVerificationTokenError,
    );

    const resentHash = createHash("sha256").update(randomUUID()).digest("hex");
    await expect(
      repository.replaceEmailVerificationToken({
        userId: account.user.id,
        tokenHash: resentHash,
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        now: new Date(now.getTime() + 25 * 60 * 60 * 1000),
        minIntervalSeconds: 60,
      }),
    ).resolves.toBe(true);
    await expect(repository.consumeEmailVerificationToken(resentHash)).resolves.toBeUndefined();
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
      platformRole: "USER",
    });

    const refreshTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const familyId = randomUUID();
    const expiresAt = new Date(Date.now() + 60_000);
    expect(
      await repository.createLoginSession({
        userId: account.user.id,
        familyId,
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
    expect(await repository.findActiveSessionByFamilyId(familyId)).toBeNull();
  });
});
