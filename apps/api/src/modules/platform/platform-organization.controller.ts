import type { RequestHandler } from "express";

import type { AdminOrganizationParams, AdminOrganizationQuery } from "@sparkpilot/shared";
import { AppError } from "../../errors/AppError.js";

import { getValidatedParams, getValidatedQuery } from "../../middleware/validate.js";
import type { AdminOrganizationService } from "./platform-organization.service.js";

export interface AdminOrganizationController {
  list: RequestHandler;
  get: RequestHandler;
  restore: RequestHandler;
}

export function createAdminOrganizationController(
  service: AdminOrganizationService,
): AdminOrganizationController {
  const list: RequestHandler = async (request, response) => {
    const query = getValidatedQuery<AdminOrganizationQuery>(request);
    response.status(200).json(await service.list(query));
  };

  const get: RequestHandler = async (request, response) => {
    const params = getValidatedParams<AdminOrganizationParams>(request);
    response.status(200).json(await service.get(params.id));
  };

  const restore: RequestHandler = async (request, response) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    const params = getValidatedParams<AdminOrganizationParams>(request);
    response.status(200).json(await service.restore(params.id, request.auth.userId));
  };

  return { list, get, restore };
}
