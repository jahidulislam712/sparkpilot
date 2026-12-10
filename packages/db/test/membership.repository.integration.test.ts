import { randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import { MemberRole } from "@sparkpilot/shared";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createAuthRepository,
  createDatabaseClient,
  createOrganizationMembershipRepository,
  createOrganizationRepository,
  type RegisterAccountInput,
  LastOrganizationOwnerError,
} from "../src/index.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const createdEmails: string[] = [];
const createdSlugs: string[] = [];

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for membership integration tests");
  }
  return database;
}

function accountInput(suffix: string): RegisterAccountInput {
  return {
    email: `membership-${suffix}@example.test`,
    name: "Membership Test",
    passwordHash: "$argon2id$test-hash",
    emailVerificationTokenHash: `verification-${suffix}`,
    emailVerificationExpiresAt: new Date(Date.now() + 60_000),
  };
}

async function removeCreatedRecords(): Promise<void> {
  if (!database) {
    return;
  }
  for (const email of createdEmails.splice(0)) {
    await database.orm.public.User.where({ email }).deleteAll();
  }
  for (const slug of createdSlugs.splice(0)) {
    await database.orm.public.Organization.where({ slug }).deleteAll();
  }
}

afterEach(removeCreatedRecords);
afterAll(async () => database?.close());

describe.skipIf(!databaseUrl)("organization membership repository", () => {
  it("protects the last owner while allowing other member removal", async () => {
    const db = getTestDatabase();
    const suffix = randomUUID();
    const ownerInput = accountInput(`${suffix}-owner`);
    const memberInput = accountInput(`${suffix}-member`);
    createdEmails.push(ownerInput.email, memberInput.email);

    const authRepository = createAuthRepository(db);
    const owner = await authRepository.register(ownerInput);
    const member = await authRepository.register(memberInput);
    const slug = `membership-${suffix}`;
    createdSlugs.push(slug);
    const organization = await createOrganizationRepository(db).createOrganization({
      userId: owner.user.id,
      name: "Membership Test",
      slug,
    });
    await db.orm.public.Membership.create({
      userId: member.user.id,
      organizationId: organization.id,
      role: MemberRole.AGENT,
    });
    const repository = createOrganizationMembershipRepository(db);

    await expect(repository.listMembers(organization.id)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: owner.user.id,
          email: ownerInput.email,
          role: MemberRole.OWNER,
        }),
        expect.objectContaining({
          userId: member.user.id,
          email: memberInput.email,
          role: MemberRole.AGENT,
        }),
      ]),
    );

    await expect(
      repository.changeRole(organization.id, owner.user.id, { role: MemberRole.ADMIN }),
    ).rejects.toBeInstanceOf(LastOrganizationOwnerError);
    await expect(repository.removeMember(organization.id, owner.user.id)).rejects.toBeInstanceOf(
      LastOrganizationOwnerError,
    );
    await expect(repository.removeMember(organization.id, member.user.id)).resolves.toBe(true);
  });
});
