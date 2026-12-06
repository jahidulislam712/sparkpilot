import type { OrganizationAccessRepository } from "@sparkpilot/db";
import type { Permission } from "@sparkpilot/shared";
import { Router, type RequestHandler } from "express";

import { createLoadOrg } from "../../middleware/load-org.js";
import { requirePermission } from "../../middleware/require-permission.js";
import { validate } from "../../middleware/validate.js";
import { organizationParamsSchema } from "@sparkpilot/shared";

export type OrganizationRouteMethod = "get" | "post" | "put" | "patch" | "delete";

export interface OrganizationRouteDefinition {
  method: OrganizationRouteMethod;
  path: string;
  permission: Permission;
  handler: RequestHandler;
  middleware?: readonly RequestHandler[];
}

export interface AuthenticatedOrganizationRouteDefinition {
  method: "get" | "post";
  path: "/";
  handler: RequestHandler;
  middleware?: readonly RequestHandler[];
}

export interface OrganizationRouteInventoryEntry {
  method: OrganizationRouteMethod;
  path: string;
  permission?: Permission;
  guards: readonly ["authenticate"] | readonly ["authenticate", "loadOrg", "requirePermission"];
}

export interface OrganizationModule {
  router: Router;
  routeInventory: readonly OrganizationRouteInventoryEntry[];
}

export function createOrganizationModule({
  accessRepository,
  authenticate,
  authenticatedRoutes,
  routes,
}: {
  accessRepository: OrganizationAccessRepository;
  authenticate: RequestHandler;
  authenticatedRoutes?: readonly AuthenticatedOrganizationRouteDefinition[];
  routes?: readonly OrganizationRouteDefinition[];
}): OrganizationModule {
  const router = Router();
  const loadOrg = createLoadOrg(accessRepository);
  const routeInventory: OrganizationRouteInventoryEntry[] = [];

  for (const routeDefinition of authenticatedRoutes ?? []) {
    const handlerChain: RequestHandler[] = [
      authenticate,
      ...(routeDefinition.middleware ?? []),
      routeDefinition.handler,
    ];
    router.route(routeDefinition.path)[routeDefinition.method](...handlerChain);
    routeInventory.push({
      method: routeDefinition.method,
      path: routeDefinition.path,
      guards: ["authenticate"],
    });
  }

  for (const routeDefinition of routes ?? []) {
    const path = `/:orgId${routeDefinition.path}`;
    const handlerChain: RequestHandler[] = [
      authenticate,
      validate({ params: organizationParamsSchema }),
      loadOrg,
      requirePermission(routeDefinition.permission),
      ...(routeDefinition.middleware ?? []),
      routeDefinition.handler,
    ];
    router.route(path)[routeDefinition.method](...handlerChain);
    routeInventory.push({
      method: routeDefinition.method,
      path,
      permission: routeDefinition.permission,
      guards: ["authenticate", "loadOrg", "requirePermission"],
    });
  }

  return { router, routeInventory };
}
