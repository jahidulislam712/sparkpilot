import { randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createAuditRepository,
  createAuthRepository,
  createDatabaseClient,
  createOrganizationRepository,
  type RegisterAccountInput,
} from "../src/index.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const createdEmails: string[] = [];
const createdSlugs: string[] = [];

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for audit integration tests");
  }
  return database;
}

async function removeCreatedRecords(): Promise<void> {
  if (!database) return;
  for (const email of createdEmails.splice(0)) {
    await database.orm.public.User.where({ email }).deleteAll();
  }
  for (const slug of createdSlugs.splice(0)) {
    await database.orm.public.Organization.where({ slug }).deleteAll();
  }
}

afterEach(removeCreatedRecords);
afterAll(async () => database?.close());

describe.skipIf(!databaseUrl)("audit repository", () => {
  it("records and lists tenant audit logs newest first", async () => {
    const db = getTestDatabase();
    const suffix = randomUUID();
    const email = `audit-${suffix}@example.test`;
    const slug = `audit-${suffix}`;
    createdEmails.push(email);
    createdSlugs.push(slug);
    const input: RegisterAccountInput = {
      email,
      name: "Audit Test",
      passwordHash: "$argon2id$test-hash",
      emailVerificationTokenHash: `verification-${suffix}`,
      emailVerificationExpiresAt: new Date(Date.now() + 60_000),
    };
    const account = await createAuthRepository(db).register(input);
    const organization = await createOrganizationRepository(db).createOrganization({
      userId: account.user.id,
      name: "Audit Test",
      slug,
    });
    const repository = createAuditRepository(db);

    await repository.record({
      organizationId: organization.id,
      actorId: account.user.id,
      action: "member.role_changed",
      targetType: "user",
      targetId: "user-2",
      metadata: { role: "ADMIN" },
    });

    const result = await repository.listForOrganization(organization.id, 20, 1);
    expect(result.total).toBe(1);
    expect(result.data[0]).toMatchObject({
      organizationId: organization.id,
      actorId: account.user.id,
      action: "member.role_changed",
      targetType: "user",
      targetId: "user-2",
      metadata: { role: "ADMIN" },
    });
  });
});
