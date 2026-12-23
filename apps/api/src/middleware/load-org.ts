import type { RequestHandler } from "express";

import type { OrganizationAccessRepository } from "@sparkpilot/db";
import type { MemberRole } from "@sparkpilot/shared";

import { AppError } from "../errors/AppError.js";
import { getValidatedParams } from "./validate.js";

export interface OrganizationContext {
  id: string;
  name: string;
  slug: string;
  role: MemberRole;
}

export function createLoadOrg(repository: OrganizationAccessRepository): RequestHandler {
  return async (request, _response, next) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }

    const { orgId } = getValidatedParams<{ orgId: string }>(request);
    if (repository.findOrganizationAccessStatus) {
      const status = await repository.findOrganizationAccessStatus(request.auth.userId, orgId);
      if (status === "suspended") {
        throw new AppError(403, "ORGANIZATION_SUSPENDED", "This organization is suspended");
      }
    }
    const access = await repository.findActiveOrganizationAccess(request.auth.userId, orgId);

    if (!access) {
      throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
    }

    request.org = { ...access.organization, role: access.role };
    next();
  };
}
