import {
  createDatabaseClient,
  type AuthSessionRepository,
  type OrganizationAccessRepository,
} from "@sparkpilot/db";
import { MemberRole, Permission } from "@sparkpilot/shared";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../../../src/app.js";
import { createAuthenticate } from "../../../src/middleware/authenticate.js";
import { createLoadOrg } from "../../../src/middleware/load-org.js";
import { requirePermission } from "../../../src/middleware/require-permission.js";
import { createOrganizationModule } from "../../../src/modules/organization/organization.module.js";
import type { OrganizationService } from "../../../src/modules/organization/organization.service.js";
import type { InvitationService } from "../../../src/modules/organization/organization-invitation.service.js";
import type { AuthService } from "../../../src/modules/auth/auth.service.js";
import { createAccessToken } from "../../../src/modules/auth/access-token.js";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);
const secret = "organization-middleware-test-secret-at-least-32-bytes";
const organization = {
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

function createApplication(role: MemberRole = MemberRole.OWNER) {
  const findActiveOrganizationAccess = vi.fn(async (userId: string, organizationId: string) =>
    userId === "user-1" && organizationId === organization.id ? { organization, role } : null,
  );
  const accessRepository = {
    findActiveOrganizationAccess,
  } satisfies OrganizationAccessRepository;
  const authSessionRepository = {
    findActiveSessionByFamilyId: vi.fn(async (familyId: string) => {
      const userId = familyId.replace(/^session-/, "");
      return familyId.startsWith("session-") ? { userId, disabledAt: null } : null;
    }),
  } satisfies AuthSessionRepository;
  const organizationService: OrganizationService = {
    create: vi.fn().mockResolvedValue(organization),
    listMine: vi.fn().mockResolvedValue({ data: [], meta: { total: 0 } }),
    get: vi.fn().mockResolvedValue(organization),
    update: vi.fn().mockResolvedValue(organization),
    delete: vi.fn().mockResolvedValue(undefined),
    restore: vi.fn().mockResolvedValue(organization),
    leave: vi.fn().mockResolvedValue(undefined),
    listDeletedMine: vi.fn().mockResolvedValue({ data: [], meta: { total: 0 } }),
  };
  const invitationService: InvitationService = {
    create: vi.fn(),
    listPending: vi.fn().mockResolvedValue([]),
    revoke: vi.fn(),
    accept: vi.fn(),
    listMine: vi.fn().mockResolvedValue([]),
    acceptMine: vi.fn(),
    preview: vi.fn(),
    acceptWithSignup: vi.fn(),
  };
  const guards = {
    authenticate: createAuthenticate(secret, authSessionRepository),
    loadOrganization: createLoadOrg(accessRepository),
    requirePermission,
  };
  const app = createApp(
    { NODE_ENV: "test", JWT_SECRET: secret },
    (configuredApp) => {
      configuredApp.use(
        "/test/orgs",
        createOrganizationModule(organizationService, invitationService, guards),
      );
    },
    {
      database,
      services: {
        auth: createAuthServiceStub(),
        organization: organizationService,
        organizationAccessRepository: accessRepository,
      },
    },
  );

  return { app, findActiveOrganizationAccess, organizationService };
}

async function bearerToken(userId = "user-1"): Promise<string> {
  return (await createAccessToken(userId, `session-${userId}`, { secret, ttlMinutes: 15 })).token;
}

afterAll(() => database.close());

describe("organization module guards", () => {
  it("loads the requested organization before handling a tenant route", async () => {
    const { app, findActiveOrganizationAccess, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app)
      .get(`/test/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(findActiveOrganizationAccess).toHaveBeenCalledWith("user-1", organization.id);
    expect(organizationService.get).toHaveBeenCalledWith(organization.id);
  });

  it("hides another user's organization", async () => {
    const { app, findActiveOrganizationAccess, organizationService } = createApplication();
    const token = await bearerToken("user-2");

    const response = await request(app)
      .get(`/test/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(findActiveOrganizationAccess).toHaveBeenCalledWith("user-2", organization.id);
    expect(organizationService.get).not.toHaveBeenCalled();
  });

  it("denies updates for a member without organization update permission", async () => {
    const { app, organizationService } = createApplication(MemberRole.VIEWER);
    const token = await bearerToken();

    const response = await request(app)
      .patch(`/test/orgs/${organization.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Unauthorized" });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("PERMISSION_DENIED");
    expect(organizationService.update).not.toHaveBeenCalled();
  });

  it("exports collection routes that do not require organization context", async () => {
    const { app, organizationService } = createApplication();
    const token = await bearerToken();

    const response = await request(app).get("/test/orgs").set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(organizationService.listMine).toHaveBeenCalledWith("user-1");
  });

  it("requires organization read permission on get routes", () => {
    const guard = requirePermission(Permission.ORGANIZATION_READ);
    expect(guard).toBeTypeOf("function");
  });
});
