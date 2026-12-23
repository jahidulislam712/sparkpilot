import type { Request, RequestHandler } from "express";

import type { OrganizationAuditLogQuery } from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import { getValidatedParams, getValidatedQuery } from "../../middleware/validate.js";
import type { AuditService } from "./audit.service.js";

export interface AuditController {
  listForOrganization: RequestHandler;
}

function getOrganizationId(request: Request): string {
  if (!request.org) {
    throw new AppError(
      403,
      "ORGANIZATION_CONTEXT_REQUIRED",
      "Organization access must be loaded before handling this request",
    );
  }
  return request.org.id;
}

export function createAuditController(service: AuditService): AuditController {
  const listForOrganization: RequestHandler = async (request, response) => {
    getValidatedParams<{ orgId: string }>(request);
    const params = getValidatedQuery<OrganizationAuditLogQuery>(request);
    const result = await service.listForOrganization(getOrganizationId(request), params);
    response.status(200).json(result);
  };

  return { listForOrganization };
}
