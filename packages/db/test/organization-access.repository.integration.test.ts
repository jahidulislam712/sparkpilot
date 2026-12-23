import { randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createAuthRepository,
  createDatabaseClient,
  createOrganizationAccessRepository,
  createOrganizationRepository,
  type RegisterAccountInput,
} from "../src/index.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const created: Array<{ email: string; organizationSlug?: string }> = [];

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for organization access integration tests");
  }
  return database;
}

function createInput(suffix: string): RegisterAccountInput {
  return {
    email: `organization-access-${suffix}@example.test`,
    name: "Organization Access Test",
    passwordHash: "$argon2id$test-hash",
    emailVerificationTokenHash: `verification-${suffix}`,
    emailVerificationExpiresAt: new Date(Date.now() + 60_000),
  };
}

async function removeCreatedRecords(): Promise<void> {
  if (!database) {
    return;
  }
  const records = created.splice(0);
  for (const email of new Set(records.map((record) => record.email))) {
    await database.orm.public.User.where({ email }).deleteAll();
  }
  const slugs = records
    .map((record) => record.organizationSlug)
    .filter((slug): slug is string => slug !== undefined);
  for (const slug of new Set(slugs)) {
    await database.orm.public.Organization.where({ slug }).deleteAll();
  }
}

afterEach(removeCreatedRecords);
afterAll(async () => database?.close());

describe.skipIf(!databaseUrl)("organization access repository", () => {
  it("requires membership and hides suspended or deleted organizations", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const account = await createAuthRepository(db).register(input);
    const slug = `organization-access-${randomUUID()}`;
    created.push({ email: input.email, organizationSlug: slug });
    const organization = await createOrganizationRepository(db).createOrganization({
      userId: account.user.id,
      name: "Organization Access Test",
      slug,
    });
    const repository = createOrganizationAccessRepository(db);

    await expect(
      repository.findActiveOrganizationAccess(account.user.id, organization.id),
    ).resolves.toEqual({
      organization,
      role: "OWNER",
    });
    await expect(
      repository.findActiveOrganizationAccess(randomUUID(), organization.id),
    ).resolves.toBeNull();

    await db.orm.public.Organization.whereUnique({ id: organization.id }).update({
      status: "SUSPENDED",
    });
    await expect(
      repository.findActiveOrganizationAccess(account.user.id, organization.id),
    ).resolves.toBeNull();
    await expect(
      repository.findOrganizationAccessStatus?.(account.user.id, organization.id),
    ).resolves.toBe("suspended");

    await db.orm.public.Organization.whereUnique({ id: organization.id }).update({
      status: "ACTIVE",
      deletedAt: new Date(),
    });
    await expect(
      repository.findActiveOrganizationAccess(account.user.id, organization.id),
    ).resolves.toBeNull();
  });
});
