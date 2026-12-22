import type { RequestHandler } from "express";

import type { AdminAuditLogQuery, AdminJobQuery } from "@sparkpilot/shared";

import { getValidatedQuery } from "../../middleware/validate.js";
import type { AdminAuditService, AdminJobService } from "./platform-observability.service.js";

export interface AdminObservabilityController {
  listAuditLogs: RequestHandler;
  listJobs: RequestHandler;
}

export function createAdminObservabilityController(
  auditService: AdminAuditService,
  jobService: AdminJobService,
): AdminObservabilityController {
  const listAuditLogs: RequestHandler = async (request, response) => {
    const query = getValidatedQuery<AdminAuditLogQuery>(request);
    response.status(200).json(await auditService.list(query));
  };

  const listJobs: RequestHandler = async (request, response) => {
    const query = getValidatedQuery<AdminJobQuery>(request);
    response.status(200).json(await jobService.list(query));
  };

  return { listAuditLogs, listJobs };
}
