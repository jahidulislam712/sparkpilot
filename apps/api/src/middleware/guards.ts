import type { RequestHandler } from "express";
import { requirePermission } from "./require-permission.js";
import type { Permission } from "@sparkpilot/shared";
import type { Services } from "../container.js";
import { createAuthenticate } from "./authenticate.js";
import { createLoadOrg } from "./load-org.js";
import { createRequirePlatformAdmin } from "./require-platform-admin.js";
import type { AuthRateLimitFactory } from "./rate-limit.js";

export interface Guards {
  authenticate: RequestHandler;
  loadOrganization: RequestHandler;
  requirePermission: (permission: Permission) => RequestHandler;
  requirePlatformAdmin: RequestHandler;
  createAuthRateLimit: AuthRateLimitFactory;
  invitationRateLimit: RequestHandler;
  createOrganizationRateLimit: RequestHandler;
}

export interface GuardDependencies {
  jwtSecret: string | undefined;
  services: Services;
  createAuthRateLimit?: AuthRateLimitFactory;
  invitationRateLimit?: RequestHandler;
  createOrganizationRateLimit?: RequestHandler;
}

export function createGuards(
  {
    jwtSecret,
    services,
    createAuthRateLimit,
    invitationRateLimit,
    createOrganizationRateLimit,
  }: GuardDependencies,
  overrides: Partial<Guards> = {},
): Guards {
  return {
    authenticate: overrides.authenticate ?? createAuthenticate(jwtSecret, services.authRepository),
    createAuthRateLimit:
      overrides.createAuthRateLimit ??
      createAuthRateLimit ??
      (() => (_request, _response, next) => next()),
    invitationRateLimit:
      overrides.invitationRateLimit ??
      invitationRateLimit ??
      ((_request, _response, next) => next()),
    createOrganizationRateLimit:
      overrides.createOrganizationRateLimit ??
      createOrganizationRateLimit ??
      ((_request, _response, next) => next()),
    loadOrganization:
      overrides.loadOrganization ?? createLoadOrg(services.organizationAccessRepository),
    requirePermission: overrides.requirePermission ?? requirePermission,
    requirePlatformAdmin:
      overrides.requirePlatformAdmin ??
      createRequirePlatformAdmin(services.platformAdminRepository),
  };
}
