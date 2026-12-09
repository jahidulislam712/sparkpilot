import { Router, type RequestHandler } from "express";
import type { OrganizationController } from "./organization.controller.js";
import {
  createOrganizationSchema,
  organizationParamsSchema,
  updateOrganizationSchema,
  Permission,
} from "@sparkpilot/shared";
import { validate } from "../../middleware/validate.js";

export interface OrganizationGuards {
  authenticate: RequestHandler;
  loadOrganization: RequestHandler;
  requirePermission: (permission: Permission) => RequestHandler;
}

export function createOrganizationRouter(
  controller: OrganizationController,
  guards: OrganizationGuards,
): Router {
  const router = Router();

  // No organization context yet: any signed-in user can perform.
  router.get("/", guards.authenticate, controller.listMine);
  router.post(
    "/",
    guards.authenticate,
    validate({ body: createOrganizationSchema }),
    controller.create,
  );

  router.get(
    "/:orgId",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.ORGANIZATION_READ),
    controller.get,
  );
  router.patch(
    "/:orgId",
    guards.authenticate,
    validate({ params: organizationParamsSchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.ORGANIZATION_UPDATE),
    validate({ body: updateOrganizationSchema }),
    controller.update,
  );
  return router;
}
