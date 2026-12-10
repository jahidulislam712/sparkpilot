import { randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  createAuthRepository,
  createDatabaseClient,
  createPlatformAdminRepository,
  PlatformAdminAlreadyExistsError,
  PlatformAdminUserNotFoundError,
  PlatformAdminUserUnavailableError,
  type RegisterAccountInput,
} from "../src/index.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const createdUsers: Array<{ id: string; email: string }> = [];
const existingAdminIds: string[] = [];

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for platform admin integration tests");
  }
  return database;
}

async function createUser(
  status: "enabled" | "disabled" | "unverified" = "enabled",
): Promise<{ id: string; email: string }> {
  const db = getTestDatabase();
  const suffix = randomUUID();
  const input: RegisterAccountInput = {
    email: `platform-admin-${suffix}@example.test`,
    name: "Platform Admin Test",
    passwordHash: "$argon2id$test-hash",
    emailVerificationTokenHash: `verification-${suffix}`,
    emailVerificationExpiresAt: new Date(Date.now() + 60_000),
  };
  const account = await createAuthRepository(db).register(input);
  const user = { id: account.user.id, email: account.user.email };
  createdUsers.push(user);

  await db.orm.public.User.whereUnique({ id: user.id }).update({
    emailVerifiedAt: status === "unverified" ? null : new Date(),
    disabledAt: status === "disabled" ? new Date() : null,
  });

  return user;
}

async function removeCreatedRecords(): Promise<void> {
  if (!database) {
    return;
  }

  const users = createdUsers.splice(0);
  for (const user of users) {
    await database.orm.public.AuditLog.where({
      action: "platform_admin.bootstrap",
      targetId: user.id,
    }).deleteAll();
  }
  for (const user of users) {
    await database.orm.public.User.whereUnique({ id: user.id }).delete();
  }
}

beforeAll(async () => {
  if (!database) {
    return;
  }

  await database.transaction(async (tx) => {
    const admins = await tx.orm.public.User.where({ platformRole: "PLATFORM_ADMIN" })
      .select("id")
      .all();
    existingAdminIds.push(...admins.map((admin) => admin.id));
    for (const admin of admins) {
      await tx.orm.public.User.whereUnique({ id: admin.id }).update({ platformRole: "USER" });
    }
  });
});
afterEach(removeCreatedRecords);
afterAll(async () => {
  if (!database) {
    return;
  }

  try {
    for (const id of existingAdminIds) {
      await database.orm.public.User.whereUnique({ id }).update({
        platformRole: "PLATFORM_ADMIN",
      });
    }
  } finally {
    await database.close();
  }
});

describe.skipIf(!databaseUrl)("platform admin repository", () => {
  it("promotes a verified enabled user and writes a system audit record", async () => {
    const db = getTestDatabase();
    const user = await createUser();
    const repository = createPlatformAdminRepository(db);

    await expect(
      repository.bootstrapFirstPlatformAdmin(` ${user.email.toUpperCase()} `),
    ).resolves.toEqual({ userId: user.id });

    const promoted = await db.orm.public.User.whereUnique({ id: user.id })
      .select("platformRole")
      .first();
    const audit = await db.orm.public.AuditLog.where({
      action: "platform_admin.bootstrap",
      targetId: user.id,
    })
      .select("actorType", "actorId")
      .first();

    expect(promoted?.platformRole).toBe("PLATFORM_ADMIN");
    expect(audit).toEqual({ actorType: "system", actorId: null });
  });

  it("rejects a second bootstrap run", async () => {
    const repository = createPlatformAdminRepository(getTestDatabase());
    const user = await createUser();

    await repository.bootstrapFirstPlatformAdmin(user.email);

    await expect(repository.bootstrapFirstPlatformAdmin(user.email)).rejects.toBeInstanceOf(
      PlatformAdminAlreadyExistsError,
    );
  });

  it("rejects an unknown email", async () => {
    const repository = createPlatformAdminRepository(getTestDatabase());

    await expect(
      repository.bootstrapFirstPlatformAdmin(`missing-${randomUUID()}@example.test`),
    ).rejects.toBeInstanceOf(PlatformAdminUserNotFoundError);
  });

  it("rejects a disabled user", async () => {
    const repository = createPlatformAdminRepository(getTestDatabase());
    const user = await createUser("disabled");

    await expect(repository.bootstrapFirstPlatformAdmin(user.email)).rejects.toBeInstanceOf(
      PlatformAdminUserUnavailableError,
    );
  });

  it("rejects an unverified user", async () => {
    const repository = createPlatformAdminRepository(getTestDatabase());
    const user = await createUser("unverified");

    await expect(repository.bootstrapFirstPlatformAdmin(user.email)).rejects.toBeInstanceOf(
      PlatformAdminUserUnavailableError,
    );
  });

  it("allows exactly one of two concurrent bootstrap runs", async () => {
    const repository = createPlatformAdminRepository(getTestDatabase());
    const first = await createUser();
    const second = await createUser();

    const outcomes = await Promise.allSettled([
      repository.bootstrapFirstPlatformAdmin(first.email),
      repository.bootstrapFirstPlatformAdmin(second.email),
    ]);

    const successes = outcomes.filter((outcome) => outcome.status === "fulfilled");
    const failure = outcomes.find(
      (outcome): outcome is PromiseRejectedResult => outcome.status === "rejected",
    );
    const firstUser = await getTestDatabase()
      .orm.public.User.whereUnique({ id: first.id })
      .select("platformRole")
      .first();
    const secondUser = await getTestDatabase()
      .orm.public.User.whereUnique({ id: second.id })
      .select("platformRole")
      .first();

    expect(successes).toHaveLength(1);
    expect(failure?.reason).toBeInstanceOf(PlatformAdminAlreadyExistsError);
    expect(
      [firstUser?.platformRole, secondUser?.platformRole].filter(
        (role) => role === "PLATFORM_ADMIN",
      ),
    ).toHaveLength(1);
  });
});
