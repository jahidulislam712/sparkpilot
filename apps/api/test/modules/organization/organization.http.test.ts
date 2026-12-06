import { createDatabaseClient, type OrganizationAccessRepository } from "@sparkpilot/db";
import { MemberRole, type OrganizationResource } from "@sparkpilot/shared";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../../../src/app.js";
import { createAccessToken } from "../../../src/modules/auth/access-token.js";
import type { AuthService } from "../../../src/modules/auth/auth.service.js";
import type { OrganizationService } from "../../../src/modules/organization/organization.service.js";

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
  };
  const organizationAccessRepository = {
    findActiveOrganizationAccess: vi.fn(async (userId: string, organizationId: string) =>
      userId === "user-1" && organizationId === organization.id ? { organization, role } : null,
    ),
  } satisfies OrganizationAccessRepository;
  const app = createApp({ NODE_ENV: "test", JWT_SECRET: secret }, undefined, {
    database,
    services: {
      auth: createAuthServiceStub(),
      organization: organizationService,
      organizationAccessRepository,
    },
  });

  return { app, organizationService, organizationAccessRepository };
}

async function bearerToken(userId = "user-1"): Promise<string> {
  return (await createAccessToken(userId, { secret, ttlMinutes: 15 })).token;
}

afterAll(() => database.close());

describe("organization collection routes", () => {
  it("creates an organization and assigns authenticated user as owner", async () => {
    const { app, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .post("/api/v1/orgs")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: " Analytical Engines ", slug: "Analytical-Engines" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(organization);
    expect(organizationService.create).toHaveBeenCalledWith("user-1", {
      name: "Analytical Engines",
      slug: "analytical-engines",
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
      .send({ name: "", slug: "Bad Slug" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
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
    expect(missingAccess.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(missingRead.status).toBe(404);
    expect(missingRead.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(nonMember.organizationService.update).not.toHaveBeenCalled();
    expect(nonMember.organizationService.get).not.toHaveBeenCalled();
    expect(deniedUpdate.status).toBe(403);
    expect(deniedUpdate.body.error.code).toBe("PERMISSION_DENIED");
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
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(organizationService.update).not.toHaveBeenCalled();
  });
});
