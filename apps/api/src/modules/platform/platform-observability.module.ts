import type { Router } from "express";

import { createAdminObservabilityController } from "./platform-observability.controller.js";
import {
  createAdminObservabilityRouter,
  type AdminObservabilityGuards,
} from "./platform-observability.routes.js";
import type { AdminAuditService, AdminJobService } from "./platform-observability.service.js";

export function createAdminObservabilityModule(
  auditService: AdminAuditService,
  jobService: AdminJobService,
  guards: AdminObservabilityGuards,
): Router {
  const controller = createAdminObservabilityController(auditService, jobService);
  return createAdminObservabilityRouter(controller, guards);
}
