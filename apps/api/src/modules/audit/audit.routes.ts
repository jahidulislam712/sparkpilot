import type { RequestHandler, Router } from "express";
import { Router as createRouter } from "express";

import {
  organizationAuditLogQuerySchema,
  Permission,
  organizationParamsSchema,
} from "@sparkpilot/shared";

import { validate } from "../../middleware/validate.js";
import type { AuditController } from "./audit.controller.js";

export interface AuditGuards {
  authenticate: RequestHandler;
  loadOrganization: RequestHandler;
  requirePermission: (permission: Permission) => RequestHandler;
}

export function createAuditRouter(controller: AuditController, guards: AuditGuards): Router {
  const router = createRouter();
  router.get(
    "/:orgId/audit-logs",
    guards.authenticate,
    validate({ params: organizationParamsSchema, query: organizationAuditLogQuerySchema }),
    guards.loadOrganization,
    guards.requirePermission(Permission.AUDIT_LOGS_READ),
    controller.listForOrganization,
  );
  return router;
}
