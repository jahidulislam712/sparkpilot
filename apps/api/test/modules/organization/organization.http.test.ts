import {
  createDatabaseClient,
  type AuthSessionRepository,
  type OrganizationAccessRepository,
} from "@sparkpilot/db";
import { MemberRole, type OrganizationResource } from "@sparkpilot/shared";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../../../src/app.js";
import { createAccessToken } from "../../../src/modules/auth/access-token.js";
import type { AuthService } from "../../../src/modules/auth/auth.service.js";
import type { InvitationService } from "../../../src/modules/organization/organization-invitation.service.js";
import type { OrganizationService } from "../../../src/modules/organization/organization.service.js";
import type { MembershipService } from "../../../src/modules/organization/membership.service.js";
import type { AuditService } from "../../../src/modules/audit/audit.service.js";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);
const secret = "organization-http-test-secret-at-least-32-bytes";
const organization: OrganizationResource = {
  id: "org-1",
  name: "Analytical Engines",
  slug: "analytical-engines",
};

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
    resendVerification: vi.fn(),
  };
}

function createApplication(role = MemberRole.OWNER) {
  const organizationService: OrganizationService = {
    create: vi.fn().mockResolvedValue(organization),
    listMine: vi.fn().mockResolvedValue({
      data: [{ ...organization, role }],
      meta: { total: 1 },
    }),
    get: vi.fn().mockResolvedValue(organization),
    update: vi.fn().mockResolvedValue({ ...organization, name: "Updated Organization" }),
    delete: vi.fn().mockResolvedValue(undefined),
    restore: vi.fn().mockResolvedValue(organization),
    leave: vi.fn().mockResolvedValue(undefined),
    listDeletedMine: vi.fn().mockResolvedValue({
      data: [],
      meta: { total: 0 },
    }),
  };
  const organizationAccessRepository = {
    findActiveOrganizationAccess: vi.fn(async (userId: string, organizationId: string) =>
      userId === "user-1" && organizationId === organization.id ? { organization, role } : null,
    ),
  } satisfies OrganizationAccessRepository;
  const authSessionRepository = {
    findActiveSessionByFamilyId: vi.fn(async (familyId: string) => {
      const userId = familyId.replace(/^session-/, "");
      return familyId.startsWith("session-") ? { userId, disabledAt: null } : null;
    }),
  } satisfies AuthSessionRepository;
  const invitation = {
    id: "invitation-1",
    email: "agent@example.test",
    role: MemberRole.AGENT,
    expiresAt: "2026-12-16T00:00:00.000Z",
    createdAt: "2026-12-09T00:00:00.000Z",
  };
  const invitationService: InvitationService = {
    create: vi.fn().mockResolvedValue(invitation),
    listPending: vi.fn().mockResolvedValue([invitation]),
    revoke: vi.fn().mockResolvedValue(invitation),
    accept: vi.fn().mockResolvedValue({
      organizationId: organization.id,
      role: MemberRole.AGENT,
    }),
    listMine: vi.fn().mockResolvedValue([
      {
        id: "invitation-1",
        organizationId: organization.id,
        organizationName: organization.name,
        role: MemberRole.AGENT,
        expiresAt: "2026-12-16T00:00:00.000Z",
        createdAt: "2026-12-09T00:00:00.000Z",
      },
    ]),
    acceptMine: vi.fn().mockResolvedValue({
      organizationId: organization.id,
      role: MemberRole.AGENT,
    }),
    preview: vi.fn().mockResolvedValue({
      organizationName: organization.name,
      email: "agent@example.test",
      accountExists: false,
      role: MemberRole.AGENT,
    }),
    acceptWithSignup: vi.fn(),
  };
  const membershipService: MembershipService = {
    list: vi.fn().mockResolvedValue({
      data: [
        {
          userId: "user-2",
          email: "agent@example.test",
          name: "Agent",
          role: MemberRole.AGENT,
          joinedAt: "2026-12-09T00:00:00.000Z",
        },
      ],
      meta: { total: 1 },
    }),
    changeRole: vi.fn().mockResolvedValue({
      userId: "user-2",
      role: MemberRole.ADMIN,
    }),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  const auditService: AuditService = {
    record: vi.fn(),
    listForOrganization: vi.fn().mockResolvedValue({
      data: [],
      pagination: {
        mode: "page",
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    }),
  };
  const app = createApp({ NODE_ENV: "test", JWT_SECRET: secret }, undefined, {
    database,
    services: {
      auth: createAuthServiceStub(),
      organization: organizationService,
      invitation: invitationService,
      membership: membershipService,
      audit: auditService,
      organizationAccessRepository,
      authRepository: authSessionRepository,
    },
  });

  return {
    app,
    organizationService,
    invitationService,
    membershipService,
    auditService,
    organizationAccessRepository,
  };
}

async function bearerToken(userId = "user-1"): Promise<string> {
  return (await createAccessToken(userId, `session-${userId}`, { secret, ttlMinutes: 15 })).token;
}

afterAll(() => database.close());

describe("organization collection routes", () => {
  it("lists pending invitations for the authenticated user", async () => {
    const { app, invitationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .get("/api/v1/orgs/invitations/mine")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(invitationService.listMine).toHaveBeenCalledWith("user-1");
  });

  it("returns no pending invitations for an unverified or unavailable account", async () => {
    const { app, invitationService } = createApplication();
    vi.mocked(invitationService.listMine).mockResolvedValue([]);
    const token = await bearerToken();

    const response = await request(app)
      .get("/api/v1/orgs/invitations/mine")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [], meta: { total: 0 } });
  });

  it("accepts a pending invitation by id", async () => {
    const { app, invitationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .post("/api/v1/orgs/invitations/invitation-1/accept")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      organizationId: organization.id,
      role: MemberRole.AGENT,
    });
    expect(invitationService.acceptMine).toHaveBeenCalledWith("user-1", "invitation-1");
  });

  it("previews an invitation without Authorization", async () => {
    const { app, invitationService } = createApplication();
    const response = await request(app)
      .post("/api/v1/orgs/invitations/preview")
      .send({ token: "invitation-token" });

    expect(response.status).toBe(200);
    expect(invitationService.preview).toHaveBeenCalledWith({ token: "invitation-token" });
  });

  it("validates invitation preview input", async () => {
    const { app, invitationService } = createApplication();
    const response = await request(app).post("/api/v1/orgs/invitations/preview").send({});

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(invitationService.preview).not.toHaveBeenCalled();
  });

  it("accepts signup and sets the refresh cookie without exposing it", async () => {
    const { app, invitationService } = createApplication();
    vi.mocked(invitationService.acceptWithSignup).mockResolvedValue({
      user: { id: "user-2", email: "agent@example.test", name: "Agent" },
      organizationId: organization.id,
      role: MemberRole.AGENT,
      accessToken: "access-token",
      tokenType: "Bearer",
      expiresIn: 900,
      refreshToken: "refresh-token",
      refreshTokenMaxAge: 30 * 24 * 60 * 60 * 1000,
    });

    const response = await request(app)
      .post("/api/v1/orgs/invitations/accept-with-signup")
      .send({ token: "invitation-token", name: " Agent ", password: "correct password" });

    expect(response.status).toBe(201);
    expect(response.body).not.toHaveProperty("refreshToken");
    expect(response.headers["set-cookie"]?.[0]).toContain("sparkpilot_refresh=refresh-token");
    expect(response.headers["set-cookie"]?.[0]).toContain("HttpOnly");
  });

  it("creates an organization and assigns authenticated user as owner", async () => {
    const { app, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: " Analytical Engines " });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(organization);
    expect(organizationService.create).toHaveBeenCalledWith("user-1", {
      name: "Analytical Engines",
    });
  });

  it("lists only the authenticated user's organizations with metadata", async () => {
    const { app, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app).get("/api/v1/orgs").set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [{ ...organization, role: MemberRole.OWNER }],
      meta: { total: 1 },
    });
    expect(organizationService.listMine).toHaveBeenCalledWith("user-1");
  });

  it("validates organization create input before calling the service", async () => {
    const { app, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(organizationService.create).not.toHaveBeenCalled();
  });
});

describe("tenant organization routes", () => {
  it("gets the loaded organization only after membership authorization", async () => {
    const { app, organizationService, organizationAccessRepository } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .get(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(organization);
    expect(organizationAccessRepository.findActiveOrganizationAccess).toHaveBeenCalledWith(
      "user-1",
      organization.id,
    );
    expect(organizationService.get).toHaveBeenCalledWith(organization.id);
  });

  it("updates organization name and slug for a permitted member", async () => {
    const { app, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .patch(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: " Updated Organization ", slug: "Updated-Org" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...organization, name: "Updated Organization" });
    expect(organizationService.update).toHaveBeenCalledWith(organization.id, {
      name: "Updated Organization",
      slug: "updated-org",
    });
  });

  it("soft-deletes an organization only for an owner and restores it within the window", async () => {
    const owner = createApplication(MemberRole.OWNER);
    const ownerToken = await bearerToken();
    const deleted = await request(owner.app)
      .delete(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    const restored = await request(owner.app)
      .post(`/api/v1/orgs/${organization.id}/restore`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(deleted.status).toBe(204);
    expect(owner.organizationService.delete).toHaveBeenCalledWith(organization.id, "user-1");
    expect(restored.status).toBe(200);
    expect(restored.body).toEqual(organization);
    expect(owner.organizationService.restore).toHaveBeenCalledWith(organization.id, "user-1");

    const admin = createApplication(MemberRole.ADMIN);
    const adminToken = await bearerToken();
    const denied = await request(admin.app)
      .delete(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe("PERMISSION_DENIED");
    expect(admin.organizationService.delete).not.toHaveBeenCalled();
  });

  it("leaves an organization and lists recently deleted organizations for the owner", async () => {
    const owner = createApplication(MemberRole.OWNER);
    const token = await bearerToken();

    const leave = await request(owner.app)
      .post(`/api/v1/orgs/${organization.id}/leave`)
      .set("Authorization", `Bearer ${token}`);
    const deleted = await request(owner.app)
      .get("/api/v1/orgs/deleted/mine")
      .set("Authorization", `Bearer ${token}`);

    expect(leave.status).toBe(204);
    expect(owner.organizationService.leave).toHaveBeenCalledWith(organization.id, "user-1");
    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({ data: [], meta: { total: 0 } });
    expect(owner.organizationService.listDeletedMine).toHaveBeenCalledWith("user-1");
  });

  it("rejects cross-organization requests and denies updates without permission", async () => {
    const nonMember = createApplication();
    const nonMemberToken = await bearerToken("user-2");
    const missingAccess = await request(nonMember.app)
      .patch(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${nonMemberToken}`)
      .send({ name: "Unauthorized" });
    const missingRead = await request(nonMember.app)
      .get(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${nonMemberToken}`);
    const viewer = createApplication(MemberRole.VIEWER);
    const viewerToken = await bearerToken();
    const deniedUpdate = await request(viewer.app)
      .patch(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ name: "Unauthorized" });

    expect(missingAccess.status).toBe(404);
    expect(missingAccess.body.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(missingRead.status).toBe(404);
    expect(missingRead.body.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(nonMember.organizationService.update).not.toHaveBeenCalled();
    expect(nonMember.organizationService.get).not.toHaveBeenCalled();
    expect(deniedUpdate.status).toBe(403);
    expect(deniedUpdate.body.code).toBe("PERMISSION_DENIED");
    expect(viewer.organizationService.update).not.toHaveBeenCalled();
  });

  it("rejects empty or invalid organization updates", async () => {
    const { app, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .patch(`/api/v1/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(organizationService.update).not.toHaveBeenCalled();
  });

  it("creates and lists invitations only with member permissions", async () => {
    const owner = createApplication();
    const ownerToken = await bearerToken();
    const created = await request(owner.app)
      .post(`/api/v1/orgs/${organization.id}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: " Agent@Example.Test ", role: MemberRole.AGENT });
    const listed = await request(owner.app)
      .get(`/api/v1/orgs/${organization.id}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(created.status).toBe(201);
    expect(created.body.email).toBe("agent@example.test");
    expect(owner.invitationService.create).toHaveBeenCalledWith(
      organization.id,
      organization.name,
      "user-1",
      { email: "agent@example.test", role: MemberRole.AGENT },
    );
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual({
      data: [
        {
          id: "invitation-1",
          email: "agent@example.test",
          role: MemberRole.AGENT,
          expiresAt: "2026-12-16T00:00:00.000Z",
          createdAt: "2026-12-09T00:00:00.000Z",
        },
      ],
      meta: { total: 1 },
    });

    const agent = createApplication(MemberRole.AGENT);
    const agentToken = await bearerToken();
    const denied = await request(agent.app)
      .post(`/api/v1/orgs/${organization.id}/invitations`)
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ email: "agent@example.test", role: MemberRole.VIEWER });
    const deniedList = await request(agent.app)
      .get(`/api/v1/orgs/${organization.id}/invitations`)
      .set("Authorization", `Bearer ${agentToken}`);

    expect(denied.status).toBe(403);
    expect(deniedList.status).toBe(403);
    expect(agent.invitationService.create).not.toHaveBeenCalled();
    expect(agent.invitationService.listPending).not.toHaveBeenCalled();
  });

  it("revokes pending invitations and accepts invitations for authenticated users", async () => {
    const { app, invitationService } = createApplication();
    const token = await bearerToken();
    const revoked = await request(app)
      .delete(`/api/v1/orgs/${organization.id}/invitations/invitation-1`)
      .set("Authorization", `Bearer ${token}`);
    const accepted = await request(app)
      .post("/api/v1/orgs/invitations/accept")
      .set("Authorization", `Bearer ${token}`)
      .send({ token: "secret-invitation-token" });

    expect(revoked.status).toBe(200);
    expect(invitationService.revoke).toHaveBeenCalledWith(
      organization.id,
      "invitation-1",
      "user-1",
    );
    expect(accepted.status).toBe(200);
    expect(invitationService.accept).toHaveBeenCalledWith("user-1", {
      token: "secret-invitation-token",
    });
  });

  it("rejects owner-role invitations and invalid tokens before service calls", async () => {
    const { app, invitationService } = createApplication();
    const token = await bearerToken();

    const invalidRole = await request(app)
      .post(`/api/v1/orgs/${organization.id}/invitations`)
      .set("Authorization", `Bearer ${token}`)
      .send({ email: "owner@example.test", role: MemberRole.OWNER });
    const invalidToken = await request(app)
      .post("/api/v1/orgs/invitations/accept")
      .set("Authorization", `Bearer ${token}`)
      .send({ token: "" });

    expect(invalidRole.status).toBe(400);
    expect(invalidToken.status).toBe(400);
    expect(invitationService.create).not.toHaveBeenCalled();
    expect(invitationService.accept).not.toHaveBeenCalled();
  });

  it("lists all organization members with read permission", async () => {
    const { app, membershipService } = createApplication();
    const token = await bearerToken();

    const listed = await request(app)
      .get(`/api/v1/orgs/${organization.id}/members`)
      .set("Authorization", `Bearer ${token}`);

    expect(listed.status).toBe(200);
    expect(listed.body).toEqual({
      data: [
        {
          userId: "user-2",
          email: "agent@example.test",
          name: "Agent",
          role: MemberRole.AGENT,
          joinedAt: "2026-12-09T00:00:00.000Z",
        },
      ],
      meta: { total: 1 },
    });
    expect(membershipService.list).toHaveBeenCalledWith(organization.id);
  });

  it("changes and removes members with the member permissions", async () => {
    const { app, membershipService } = createApplication();
    const token = await bearerToken();

    const changed = await request(app)
      .patch(`/api/v1/orgs/${organization.id}/members/user-2`)
      .set("Authorization", `Bearer ${token}`)
      .send({ role: MemberRole.ADMIN });
    const removed = await request(app)
      .delete(`/api/v1/orgs/${organization.id}/members/user-2`)
      .set("Authorization", `Bearer ${token}`);

    expect(changed.body).toEqual({ userId: "user-2", role: MemberRole.ADMIN });
    expect(changed.status).toBe(200);
    expect(membershipService.changeRole).toHaveBeenCalledWith(
      organization.id,
      "user-2",
      { role: MemberRole.ADMIN },
      "user-1",
    );
    expect(removed.status).toBe(204);
    expect(membershipService.remove).toHaveBeenCalledWith(organization.id, "user-2", "user-1");
  });

  it("lists audit logs only for owners and admins", async () => {
    const owner = createApplication(MemberRole.OWNER);
    const ownerToken = await bearerToken();
    const listed = await request(owner.app)
      .get(
        `/api/v1/orgs/${organization.id}/audit-logs?page=1&limit=20&action=member.role_changed&from=2026-12-01T00%3A00%3A00.000Z&to=2026-12-31T23%3A59%3A59.000Z`,
      )
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(listed.status).toBe(200);
    expect(owner.auditService.listForOrganization).toHaveBeenCalledWith(
      organization.id,
      expect.objectContaining({ page: 1, limit: 20 }),
    );

    const agent = createApplication(MemberRole.AGENT);
    const agentToken = await bearerToken();
    const denied = await request(agent.app)
      .get(`/api/v1/orgs/${organization.id}/audit-logs`)
      .set("Authorization", `Bearer ${agentToken}`);

    expect(denied.status).toBe(403);
    expect(agent.auditService.listForOrganization).not.toHaveBeenCalled();
  });

  it("allows only owners to transfer ownership", async () => {
    const admin = createApplication(MemberRole.ADMIN);
    const adminToken = await bearerToken();

    const denied = await request(admin.app)
      .patch(`/api/v1/orgs/${organization.id}/members/user-2`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: MemberRole.OWNER });

    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe("ORGANIZATION_OWNER_REQUIRED");
    expect(admin.membershipService.changeRole).not.toHaveBeenCalled();
  });

  it("validates member roles and denies member management without permission", async () => {
    const owner = createApplication();
    const ownerToken = await bearerToken();
    const invalid = await request(owner.app)
      .patch(`/api/v1/orgs/${organization.id}/members/user-2`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: "SUPERUSER" });

    const agent = createApplication(MemberRole.AGENT);
    const agentToken = await bearerToken();
    const deniedChange = await request(agent.app)
      .patch(`/api/v1/orgs/${organization.id}/members/user-2`)
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ role: MemberRole.VIEWER });
    const deniedRemove = await request(agent.app)
      .delete(`/api/v1/orgs/${organization.id}/members/user-2`)
      .set("Authorization", `Bearer ${agentToken}`);
    const deniedList = await request(agent.app)
      .get(`/api/v1/orgs/${organization.id}/members`)
      .set("Authorization", `Bearer ${agentToken}`);

    expect(invalid.status).toBe(400);
    expect(owner.membershipService.changeRole).not.toHaveBeenCalled();
    expect(deniedChange.status).toBe(403);
    expect(deniedRemove.status).toBe(403);
    expect(deniedList.status).toBe(403);
    expect(agent.membershipService.changeRole).not.toHaveBeenCalled();
    expect(agent.membershipService.remove).not.toHaveBeenCalled();
    expect(agent.membershipService.list).not.toHaveBeenCalled();
  });

  it("rejects forged write calls from a VIEWER token on every tenant write endpoint", async () => {
    const viewer = createApplication(MemberRole.VIEWER);
    const token = await bearerToken();
    const orgUrl = `/api/v1/orgs/${organization.id}`;
    const forgedCalls = [
      ["PATCH org", () => request(viewer.app).patch(orgUrl).send({ name: "Hijacked" })],
      [
        "POST invitation",
        () =>
          request(viewer.app).post(`${orgUrl}/invitations`).send({
            email: "intruder@example.test",
            role: MemberRole.ADMIN,
          }),
      ],
      ["DELETE invitation", () => request(viewer.app).delete(`${orgUrl}/invitations/invitation-1`)],
      [
        "PATCH member role",
        () =>
          request(viewer.app).patch(`${orgUrl}/members/user-2`).send({ role: MemberRole.OWNER }),
      ],
      ["DELETE member", () => request(viewer.app).delete(`${orgUrl}/members/user-2`)],
      ["DELETE organization", () => request(viewer.app).delete(orgUrl)],
    ] as const;

    for (const [label, send] of forgedCalls) {
      const response = await send().set("Authorization", `Bearer ${token}`);

      expect(response.status, label).toBe(403);
      expect(response.body.code, label).toBe("PERMISSION_DENIED");
    }

    expect(viewer.organizationService.update).not.toHaveBeenCalled();
    expect(viewer.invitationService.create).not.toHaveBeenCalled();
    expect(viewer.invitationService.revoke).not.toHaveBeenCalled();
    expect(viewer.membershipService.changeRole).not.toHaveBeenCalled();
    expect(viewer.membershipService.remove).not.toHaveBeenCalled();
  });
});
