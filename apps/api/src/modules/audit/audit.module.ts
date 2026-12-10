import type { Router } from "express";

import { createAuditController } from "./audit.controller.js";
import { createAuditRouter, type AuditGuards } from "./audit.routes.js";
import type { AuditService } from "./audit.service.js";

export function createAuditModule(service: AuditService, guards: AuditGuards): Router {
  const controller = createAuditController(service);
  return createAuditRouter(controller, guards);
}
