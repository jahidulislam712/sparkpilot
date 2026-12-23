import { randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createAuthRepository,
  createDatabaseClient,
  createOrganizationRepository,
  DuplicateOrganizationSlugError,
  OrganizationLimitReachedError,
  type RegisterAccountInput,
} from "../src/index.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const created: Array<{ email: string; organizationSlug?: string }> = [];

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for organization integration tests");
  }
  return database;
}

function createInput(suffix: string): RegisterAccountInput {
  return {
    email: `organization-${suffix}@example.test`,
    name: "Organization Test",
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

describe.skipIf(!databaseUrl)("organization repository", () => {
  it("rejects a sixth organization owned by the same user", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const account = await createAuthRepository(db).register(input);
    const repository = createOrganizationRepository(db);

    for (let index = 0; index < 5; index += 1) {
      const slug = `limit-${randomUUID()}`;
      created.push({ email: input.email, organizationSlug: slug });
      await repository.createOrganization({
        userId: account.user.id,
        name: `Limit ${index + 1}`,
        slug,
      });
    }

    const sixthSlug = `limit-${randomUUID()}`;
    created.push({ email: input.email, organizationSlug: sixthSlug });
    await expect(
      repository.createOrganization({
        userId: account.user.id,
        name: "Limit 6",
        slug: sixthSlug,
      }),
    ).rejects.toBeInstanceOf(OrganizationLimitReachedError);
  });

  it("creates owner membership, lists only active memberships, and updates organization", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const account = await createAuthRepository(db).register(input);
    const repository = createOrganizationRepository(db);
    const createdSlug = `new-${randomUUID()}`;
    const updatedSlug = `updated-${randomUUID()}`;
    created.push({ email: input.email, organizationSlug: createdSlug });
    created.push({ email: input.email, organizationSlug: updatedSlug });

    const newOrganization = await repository.createOrganization({
      userId: account.user.id,
      name: "New Organization",
      slug: createdSlug,
    });
    const membership = await db.orm.public.Membership.where({
      userId: account.user.id,
      organizationId: newOrganization.id,
    })
      .select("role")
      .first();
    expect(membership?.role).toBe("OWNER");
    await expect(repository.listOrganizationsForUser(account.user.id)).resolves.toEqual([
      { ...newOrganization, role: "OWNER" },
    ]);
    await expect(repository.listOrganizationsForUser(randomUUID())).resolves.toEqual([]);

    const updatedOrganization = await repository.updateOrganization(newOrganization.id, {
      name: "Updated Organization",
      slug: updatedSlug,
    });
    expect(updatedOrganization).toEqual({
      id: newOrganization.id,
      name: "Updated Organization",
      slug: updatedSlug,
    });
    await expect(repository.findActiveOrganization(newOrganization.id)).resolves.toEqual(
      updatedOrganization,
    );
    await expect(
      repository.createOrganization({
        userId: account.user.id,
        name: "Duplicate Slug",
        slug: updatedSlug,
      }),
    ).rejects.toBeInstanceOf(DuplicateOrganizationSlugError);

    await db.orm.public.Organization.whereUnique({ id: newOrganization.id }).update({
      status: "SUSPENDED",
    });
    await expect(repository.findActiveOrganization(newOrganization.id)).resolves.toBeNull();
    await expect(
      repository.updateOrganization(newOrganization.id, { name: "Unavailable" }),
    ).resolves.toBeNull();
    await expect(repository.listOrganizationsForUser(account.user.id)).resolves.toEqual([]);

    await db.orm.public.Organization.whereUnique({ id: newOrganization.id }).update({
      status: "ACTIVE",
      deletedAt: new Date(),
    });
    await expect(repository.findActiveOrganization(newOrganization.id)).resolves.toBeNull();
    await expect(repository.listOrganizationsForUser(account.user.id)).resolves.toEqual([]);

    await db.orm.public.Organization.whereUnique({ id: newOrganization.id }).update({
      deletedAt: null,
      purgeAfter: null,
      status: "ACTIVE",
    });
    await expect(
      repository.softDeleteOrganization(newOrganization.id, account.user.id),
    ).resolves.toBe("deleted");
    await expect(repository.findActiveOrganization(newOrganization.id)).resolves.toBeNull();
    await expect(repository.listOrganizationsForUser(account.user.id)).resolves.toEqual([]);
    await expect(
      repository.restoreOrganizationByOwner(newOrganization.id, account.user.id),
    ).resolves.toBe("restored");
    await expect(repository.findActiveOrganization(newOrganization.id)).resolves.toMatchObject({
      id: newOrganization.id,
      name: "Updated Organization",
      slug: updatedSlug,
    });

    const memberInput = createInput(randomUUID());
    created.push(memberInput);
    const member = await createAuthRepository(db).register(memberInput);
    await db.orm.public.Membership.create({
      organizationId: newOrganization.id,
      userId: member.user.id,
      role: "AGENT",
    });
    await expect(repository.leaveOrganization(newOrganization.id, member.user.id)).resolves.toBe(
      "left",
    );
    await expect(
      db.orm.public.Membership.where({
        organizationId: newOrganization.id,
        userId: member.user.id,
      })
        .select("id")
        .first(),
    ).resolves.toBeNull();

    await expect(repository.leaveOrganization(newOrganization.id, account.user.id)).resolves.toBe(
      "last_owner",
    );

    await expect(
      repository.softDeleteOrganization(newOrganization.id, account.user.id),
    ).resolves.toBe("deleted");
    await expect(
      repository.listDeletedOrganizationsForOwner(account.user.id),
    ).resolves.toMatchObject({
      meta: { total: 1 },
      data: [
        expect.objectContaining({
          id: newOrganization.id,
          name: "Updated Organization",
          slug: updatedSlug,
        }),
      ],
    });

    await expect(
      repository.restoreOrganizationByOwner(newOrganization.id, account.user.id),
    ).resolves.toBe("restored");
    await expect(repository.leaveOrganization(newOrganization.id, account.user.id)).resolves.toBe(
      "last_owner",
    );

    await expect(
      repository.softDeleteOrganization(newOrganization.id, account.user.id),
    ).resolves.toBe("deleted");
    await db.orm.public.Organization.whereUnique({ id: newOrganization.id }).update({
      purgeAfter: new Date(Date.now() - 60_000),
    });
    await expect(
      repository.restoreOrganizationByOwner(newOrganization.id, account.user.id),
    ).resolves.toBe("expired");
  });
});
