import { createHash, randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import {
  createAuthRepository,
  createDatabaseClient,
  createOrganizationAccessRepository,
  createOrganizationInvitationRepository,
  createOrganizationRepository,
  type RegisterAccountInput,
} from "@sparkpilot/db";
import { MemberRole } from "@sparkpilot/shared";
import request from "supertest";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../../src/app.js";
import { createMailer } from "../../../src/infrastructure/mailer.js";
import { createAccessToken } from "../../../src/modules/auth/access-token.js";
import type { AuthService } from "../../../src/modules/auth/auth.service.js";
import { createInvitationService } from "../../../src/modules/organization/organization-invitation.service.js";
import { createOrganizationService } from "../../../src/modules/organization/organization.service.js";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const secret = "organization-invitation-integration-secret-at-least-32-bytes";
const created: Array<{ email: string; organizationSlug?: string }> = [];
const mailpitBaseUrl = `http://127.0.0.1:${env.MAILPIT_HTTP_PORT}`;

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for invitation integration tests");
  }
  return database;
}

function createInput(suffix: string): RegisterAccountInput {
  return {
    email: `invitation-${suffix}@example.test`,
    name: "Invitation Integration Test",
    passwordHash: "$argon2id$test-hash",
    emailVerificationTokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
    emailVerificationExpiresAt: new Date(Date.now() + 60_000),
  };
}

function createAuthServiceStub(): AuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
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
    .filter((slug): slug is string => Boolean(slug));

  for (const slug of new Set(slugs)) {
    await database.orm.public.Organization.where({ slug }).deleteAll();
  }
}

async function waitForInvitationToken(email: string): Promise<string> {
  const url = new URL("/view/latest.txt", mailpitBaseUrl);
  url.searchParams.set("query", `to:${email}`);

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const response = await fetch(url);
    if (response.ok) {
      const body = await response.text();
      const actionUrl = body.match(/Accept invitation: (\S+)/)?.[1];
      const token = actionUrl ? new URL(actionUrl).hash.replace(/^#token=/, "") : null;
      if (!token) {
        throw new Error("Mailpit invitation email did not include an action link");
      }
      return token;
    }
    if (response.status !== 404) {
      throw new Error(`Mailpit returned HTTP ${response.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Timed out waiting for invitation email in Mailpit");
}

async function bearerToken(userId: string): Promise<string> {
  return (await createAccessToken(userId, `session-${userId}`, { secret, ttlMinutes: 15 })).token;
}

afterEach(removeCreatedRecords);
afterAll(async () => database?.close());

describe.skipIf(!databaseUrl)("organization invitations through Mailpit", () => {
  it("sends a hashed expiring invitation, accepts it, and revokes another pending invite", async () => {
    const db = getTestDatabase();
    const suffix = randomUUID();
    const ownerInput = createInput(`${suffix}-owner`);
    const inviteeInput = createInput(`${suffix}-invitee`);
    const revokedInput = createInput(`${suffix}-revoked`);
    created.push(ownerInput, inviteeInput, revokedInput);

    const authRepository = createAuthRepository(db);
    const owner = await authRepository.register(ownerInput);
    const invitee = await authRepository.register(inviteeInput);
    const revokedInvitee = await authRepository.register(revokedInput);
    for (const user of [owner.user, invitee.user, revokedInvitee.user]) {
      await db.orm.public.User.whereUnique({ id: user.id }).update({
        emailVerifiedAt: new Date(),
      });
      await authRepository.createLoginSession({
        userId: user.id,
        familyId: `session-${user.id}`,
        tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
    }

    const organizationRepository = createOrganizationRepository(db);
    const ownerOrganization = await organizationRepository.createOrganization({
      userId: owner.user.id,
      name: "Invitation Owner Organization",
      slug: `invitation-owner-${suffix}`,
    });
    created.push({ email: ownerInput.email, organizationSlug: ownerOrganization.slug });

    const invitationRepository = createOrganizationInvitationRepository(db);
    const organizationAccessRepository = createOrganizationAccessRepository(db);
    const invitationService = createInvitationService({
      repository: invitationRepository,
      mailer: createMailer({
        mode: "smtp",
        host: "127.0.0.1",
        port: env.MAILPIT_SMTP_PORT,
        secure: false,
        from: "no-reply@sparkpilot.local",
      }),
      webAppUrl: env.WEB_APP_URL,
    });
    const organizationService = createOrganizationService(organizationRepository);
    const app = createApp({ NODE_ENV: "test", JWT_SECRET: secret }, undefined, {
      database: db,
      services: {
        auth: createAuthServiceStub(),
        authRepository,
        organization: organizationService,
        invitation: invitationService,
        organizationAccessRepository,
      },
    });
    const ownerToken = await bearerToken(owner.user.id);

    const createResponse = await request(app)
      .post(`/api/v1/orgs/${ownerOrganization.id}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: inviteeInput.email, role: MemberRole.AGENT });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body).not.toHaveProperty("token");
    const token = await waitForInvitationToken(inviteeInput.email);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const storedInvitation = await db.orm.public.Invitation.whereUnique({ tokenHash })
      .select("id", "tokenHash", "expiresAt")
      .first();
    expect(storedInvitation).not.toBeNull();
    expect(storedInvitation?.tokenHash).not.toBe(token);
    expect((storedInvitation?.expiresAt.getTime() ?? 0) - Date.now()).toBeGreaterThan(
      6 * 24 * 60 * 60 * 1000,
    );

    const inviteePending = await request(app)
      .get("/api/v1/orgs/invitations/mine")
      .set("Authorization", `Bearer ${await bearerToken(invitee.user.id)}`);
    expect(inviteePending.status).toBe(200);
    expect(inviteePending.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: storedInvitation?.id,
          organizationId: ownerOrganization.id,
          organizationName: "Invitation Owner Organization",
        }),
      ]),
    );

    const wrongUserAcceptance = await request(app)
      .post(`/api/v1/orgs/invitations/${storedInvitation?.id}/accept`)
      .set("Authorization", `Bearer ${await bearerToken(revokedInvitee.user.id)}`);
    expect(wrongUserAcceptance.status).toBe(404);
    expect(wrongUserAcceptance.body.code).toBe("INVITATION_NOT_FOUND");

    const listed = await request(app)
      .get(`/api/v1/orgs/${ownerOrganization.id}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(listed.status, JSON.stringify(listed.body)).toBe(200);
    expect(listed.body.data).toHaveLength(1);

    const wrongAccountToken = await bearerToken(revokedInvitee.user.id);
    const wrongAccountAcceptance = await request(app)
      .post("/api/v1/orgs/invitations/accept")
      .set("Authorization", `Bearer ${wrongAccountToken}`)
      .send({ token });
    expect(wrongAccountAcceptance.status).toBe(403);
    expect(wrongAccountAcceptance.body.code).toBe("INVITATION_EMAIL_MISMATCH");

    const inviteeToken = await bearerToken(invitee.user.id);
    const accepted = await request(app)
      .post("/api/v1/orgs/invitations/accept")
      .set("Authorization", `Bearer ${inviteeToken}`)
      .send({ token });
    expect(accepted.status).toBe(200);
    expect(accepted.body).toEqual({
      organizationId: ownerOrganization.id,
      role: MemberRole.AGENT,
    });
    expect(
      await db.orm.public.Membership.where({
        userId: invitee.user.id,
        organizationId: ownerOrganization.id,
      })
        .select("role")
        .first(),
    ).toEqual({ role: MemberRole.AGENT });

    const expectOwnerAccess = async (stage: string) => {
      const organization = await db.orm.public.Organization.whereUnique({
        id: ownerOrganization.id,
      })
        .select("id", "status", "deletedAt")
        .first();
      expect(organization, `${stage}: organization state`).toEqual({
        id: ownerOrganization.id,
        status: "ACTIVE",
        deletedAt: null,
      });

      const memberships = await db.orm.public.Membership.where({
        organizationId: ownerOrganization.id,
      })
        .select("userId", "role")
        .all();
      expect(memberships, `${stage}: owner membership`).toContainEqual({
        userId: owner.user.id,
        role: MemberRole.OWNER,
      });
      await expect(
        organizationAccessRepository.findActiveOrganizationAccess(
          owner.user.id,
          ownerOrganization.id,
        ),
        `${stage}: owner access lookup`,
      ).resolves.toEqual({ organization: ownerOrganization, role: MemberRole.OWNER });
    };

    await expectOwnerAccess("after acceptance");
    const replay = await request(app)
      .post("/api/v1/orgs/invitations/accept")
      .set("Authorization", `Bearer ${inviteeToken}`)
      .send({ token });
    expect(replay.status).toBe(400);
    expect(replay.body.code).toBe("INVALID_INVITATION_TOKEN");
    await expectOwnerAccess("after replay");
    const listedAfterAcceptance = await request(app)
      .get(`/api/v1/orgs/${ownerOrganization.id}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(listedAfterAcceptance.status, JSON.stringify(listedAfterAcceptance.body)).toBe(200);
    expect(listedAfterAcceptance.body).toEqual({ data: [], meta: { total: 0 } });

    const secondInvite = await request(app)
      .post(`/api/v1/orgs/${ownerOrganization.id}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: revokedInput.email, role: MemberRole.VIEWER });
    expect(secondInvite.status).toBe(201);
    const revokedToken = await waitForInvitationToken(revokedInput.email);
    const revokeResponse = await request(app)
      .delete(`/api/v1/orgs/${ownerOrganization.id}/invitations/${secondInvite.body.id}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(revokeResponse.status).toBe(200);
    const revokedAcceptance = await request(app)
      .post("/api/v1/orgs/invitations/accept")
      .set("Authorization", `Bearer ${await bearerToken(revokedInvitee.user.id)}`)
      .send({ token: revokedToken });
    expect(revokedAcceptance.status).toBe(400);
    expect(revokedAcceptance.body.code).toBe("INVALID_INVITATION_TOKEN");
    const listedAfterRevocation = await request(app)
      .get(`/api/v1/orgs/${ownerOrganization.id}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(listedAfterRevocation.status, JSON.stringify(listedAfterRevocation.body)).toBe(200);
    expect(listedAfterRevocation.body).toEqual({ data: [], meta: { total: 0 } });
  }, 30_000);
});
