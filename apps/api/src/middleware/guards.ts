import type { RequestHandler } from "express";
import { requirePermission } from "./require-permission.js";
import type { Permission } from "@sparkpilot/shared";
import type { Services } from "../container.js";
import { createAuthenticate } from "./authenticate.js";
import { createLoadOrg } from "./load-org.js";
import { createRequirePlatformAdmin } from "./require-platform-admin.js";

export interface Guards {
  authenticate: RequestHandler;
  loadOrganization: RequestHandler;
  requirePermission: (permission: Permission) => RequestHandler;
  requirePlatformAdmin: RequestHandler;
  authRateLimit: RequestHandler;
}

export interface GuardDependencies {
  jwtSecret: string | undefined;
  services: Services;
  authRateLimit?: RequestHandler;
}

export function createGuards(
  { jwtSecret, services, authRateLimit }: GuardDependencies,
  overrides: Partial<Guards> = {},
): Guards {
  return {
    authenticate: overrides.authenticate ?? createAuthenticate(jwtSecret),
    authRateLimit:
      overrides.authRateLimit ?? authRateLimit ?? ((_request, _response, next) => next()),
    loadOrganization:
      overrides.loadOrganization ?? createLoadOrg(services.organizationAccessRepository),
    requirePermission: overrides.requirePermission ?? requirePermission,
    requirePlatformAdmin:
      overrides.requirePlatformAdmin ??
      createRequirePlatformAdmin(services.platformAdminRepository),
  };
}
