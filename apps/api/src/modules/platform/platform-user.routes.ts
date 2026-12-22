import { Router, type RequestHandler } from "express";

import { adminUserParamsSchema, adminUserQuerySchema } from "@sparkpilot/shared";

import { validate } from "../../middleware/validate.js";
import type { AdminUserController } from "./platform-user.controller.js";

export interface AdminUserGuards {
  authenticate: RequestHandler;
  requirePlatformAdmin: RequestHandler;
}

export function createAdminUserRouter(
  controller: AdminUserController,
  guards: AdminUserGuards,
): Router {
  const router = Router();

  router.get(
    "/",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ query: adminUserQuerySchema }),
    controller.list,
  );
  router.post(
    "/:id/disable",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ params: adminUserParamsSchema }),
    controller.disable,
  );
  router.post(
    "/:id/enable",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ params: adminUserParamsSchema }),
    controller.enable,
  );
  router.post(
    "/:id/logout",
    guards.authenticate,
    guards.requirePlatformAdmin,
    validate({ params: adminUserParamsSchema }),
    controller.forceLogout,
  );

  return router;
}
