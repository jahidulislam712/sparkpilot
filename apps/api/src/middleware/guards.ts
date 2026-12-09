import type { RequestHandler } from "express";
import { requirePermission } from "./require-permission.js";
import type { Permission } from "@sparkpilot/shared";
import type { Services } from "../container.js";
import { createAuthenticate } from "./authenticate.js";
import { createLoadOrg } from "./load-org.js";

export interface Guards {
  authenticate: RequestHandler;
  loadOrganization: RequestHandler;
  requirePermission: (permission: Permission) => RequestHandler;
}

export interface GuardDependencies {
  jwtSecret: string | undefined;
  services: Services;
}

export function createGuards(
  { jwtSecret, services }: GuardDependencies,
  overrides: Partial<Guards> = {},
): Guards {
  return {
    authenticate: overrides.authenticate ?? createAuthenticate(jwtSecret),
    loadOrganization:
      overrides.loadOrganization ?? createLoadOrg(services.organizationAccessRepository),
    requirePermission: overrides.requirePermission ?? requirePermission,
  };
}
