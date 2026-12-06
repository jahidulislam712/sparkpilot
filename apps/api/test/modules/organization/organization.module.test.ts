import { createDatabaseClient, type OrganizationAccessRepository } from "@sparkpilot/db";
import { MemberRole, Permission } from "@sparkpilot/shared";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../../../src/app.js";
import { createAuthenticate } from "../../../src/middleware/authenticate.js";
import { createOrganizationController } from "../../../src/modules/organization/organization.controller.js";
import {
  createOrganizationModule,
  type OrganizationRouteDefinition,
} from "../../../src/modules/organization/organization.module.js";
import { createOrganizationRoutes } from "../../../src/modules/organization/organization.routes.js";
import type { OrganizationService } from "../../../src/modules/organization/organization.service.js";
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

function createApplication(
  role: MemberRole = MemberRole.OWNER,
  permission: Permission = Permission.BOTS_READ,
) {
  const findActiveOrganizationAccess = vi.fn(async (userId: string, organizationId: string) => {
    if (userId !== "user-1" || organizationId !== organization.id) {
      return null;
    }

    return { organization, role };
  });
  const accessRepository = {
    findActiveOrganizationAccess,
  } satisfies OrganizationAccessRepository;
  const handler = vi.fn();
  const route: OrganizationRouteDefinition = {
    method: "get",
    path: "/bots",
    permission,
    handler: (request, response) => {
      handler();
      response.status(200).json({ organization: request.org });
    },
  };
  const organizationModule = createOrganizationModule({
    accessRepository,
    authenticate: createAuthenticate(secret),
    routes: [route],
  });
  const app = createApp(
    { NODE_ENV: "test", JWT_SECRET: secret },
    (configuredApp) => {
      configuredApp.use("/test/orgs", organizationModule.router);
    },
    {
      database,
      services: {
        auth: createAuthServiceStub(),
        organizationAccessRepository: accessRepository,
      },
    },
  );

  return {
    app,
    findActiveOrganizationAccess,
    handler,
    routeInventory: organizationModule.routeInventory,
  };
}

afterAll(() => database.close());

describe("organization route guards", () => {
  it("registers every production organization route with its required guards", () => {
    const organizationService: OrganizationService = {
      create: vi.fn(),
      listMine: vi.fn(),
      get: vi.fn(),
      update: vi.fn(),
    };
    const organizationModule = createOrganizationModule({
      accessRepository: {
        findActiveOrganizationAccess: vi.fn(),
      },
      authenticate: createAuthenticate(secret),
      ...createOrganizationRoutes(createOrganizationController(organizationService)),
    });

    expect(organizationModule.routeInventory).toEqual([
      { method: "get", path: "/", guards: ["authenticate"] },
      { method: "post", path: "/", guards: ["authenticate"] },
      {
        method: "get",
        path: "/:orgId",
        permission: Permission.ORGANIZATION_READ,
        guards: ["authenticate", "loadOrg", "requirePermission"],
      },
      {
        method: "patch",
        path: "/:orgId",
        permission: Permission.ORGANIZATION_UPDATE,
        guards: ["authenticate", "loadOrg", "requirePermission"],
      },
    ]);
  });

  it("records auth, organization, and permission guards for every mounted route", () => {
    const { routeInventory } = createApplication();

    expect(routeInventory).toEqual([
      {
        method: "get",
        path: "/:orgId/bots",
        permission: Permission.BOTS_READ,
        guards: ["authenticate", "loadOrg", "requirePermission"],
      },
    ]);
  });

  it("loads the requested organization and membership role before handling the route", async () => {
    const { app, findActiveOrganizationAccess } = createApplication();
    const token = (await createAccessToken("user-1", { secret, ttlMinutes: 15 })).token;

    const response = await request(app)
      .get(`/test/orgs/${organization.id}/bots`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.organization).toEqual({ ...organization, role: MemberRole.OWNER });
    expect(findActiveOrganizationAccess).toHaveBeenCalledWith("user-1", organization.id);
  });

  it("hides another user's organization and blocks routes for missing membership", async () => {
    const { app, findActiveOrganizationAccess, handler } = createApplication();
    const token = (await createAccessToken("user-2", { secret, ttlMinutes: 15 })).token;

    const response = await request(app)
      .get(`/test/orgs/${organization.id}/bots`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(findActiveOrganizationAccess).toHaveBeenCalledWith("user-2", organization.id);
    expect(handler).not.toHaveBeenCalled();
  });

  it("denies role without route permission", async () => {
    const { app } = createApplication(MemberRole.VIEWER, Permission.BOTS_DELETE);
    const token = (await createAccessToken("user-1", { secret, ttlMinutes: 15 })).token;

    const response = await request(app)
      .get(`/test/orgs/${organization.id}/bots`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("PERMISSION_DENIED");
  });
});
