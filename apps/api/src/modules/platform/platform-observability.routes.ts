import { Router, type RequestHandler } from "express";

import { adminAuditLogQuerySchema, adminJobQuerySchema } from "@sparkpilot/shared";

import { validate } from "../../middleware/validate.js";
import type { AdminObservabilityController } from "./platform-observability.controller.js";

export interface AdminObservabilityGuards {
  authenticate: RequestHandler;
  requirePlatformAdmin: RequestHandler;
}

export function createAdminObservabilityRouter(
  controller: AdminObservabilityController,
  guards: AdminObservabilityGuards,
): Router {
  const router = Router();
  router.use(guards.authenticate, guards.requirePlatformAdmin);
  router.get(
    "/audit-logs",
    validate({ query: adminAuditLogQuerySchema }),
    controller.listAuditLogs,
  );
  router.get("/jobs", validate({ query: adminJobQuerySchema }), controller.listJobs);
  return router;
}
