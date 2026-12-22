import { Router, type RequestHandler } from "express";

import {
  adminOrganizationParamsSchema,
  adminOrganizationPurgeSchema,
  adminOrganizationQuerySchema,
} from "@sparkpilot/shared";

import { validate } from "../../middleware/validate.js";
import type { AdminOrganizationController } from "./platform-organization.controller.js";

export interface AdminOrganizationGuards {
  authenticate: RequestHandler;
  requirePlatformAdmin: RequestHandler;
}

export function createAdminOrganizationRouter(
  controller: AdminOrganizationController,
  guards: AdminOrganizationGuards,
): Router {
  const router = Router();

  router.get(
    "/",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ query: adminOrganizationQuerySchema }),
    controller.list,
  );
  router.get(
    "/:id",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ params: adminOrganizationParamsSchema }),
    controller.get,
  );
  router.post(
    "/:id/restore",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ params: adminOrganizationParamsSchema }),
    controller.restore,
  );
  router.post(
    "/:id/suspend",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ params: adminOrganizationParamsSchema }),
    controller.suspend,
  );
  router.post(
    "/:id/unsuspend",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ params: adminOrganizationParamsSchema }),
    controller.unsuspend,
  );
  router.delete(
    "/:id/purge",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({
      params: adminOrganizationParamsSchema,
      body: adminOrganizationPurgeSchema,
    }),
    controller.purge,
  );

  return router;
}
