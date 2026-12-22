import type { RequestHandler } from "express";

import type {
  AdminOrganizationParams,
  AdminOrganizationPurgeInput,
  AdminOrganizationQuery,
} from "@sparkpilot/shared";
import { AppError } from "../../errors/AppError.js";

import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import type { AdminOrganizationService } from "./platform-organization.service.js";

export interface AdminOrganizationController {
  list: RequestHandler;
  get: RequestHandler;
  restore: RequestHandler;
  suspend: RequestHandler;
  unsuspend: RequestHandler;
  purge: RequestHandler;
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

  const suspend: RequestHandler = async (request, response) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    const params = getValidatedParams<AdminOrganizationParams>(request);
    response.status(200).json(await service.suspend(params.id, request.auth.userId));
  };

  const unsuspend: RequestHandler = async (request, response) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    const params = getValidatedParams<AdminOrganizationParams>(request);
    response.status(200).json(await service.unsuspend(params.id, request.auth.userId));
  };

  const purge: RequestHandler = async (request, response) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    const params = getValidatedParams<AdminOrganizationParams>(request);
    const body = getValidatedBody<AdminOrganizationPurgeInput>(request);
    await service.purge(params.id, request.auth.userId, body.confirmation);
    response.status(204).send();
  };

  return { list, get, restore, suspend, unsuspend, purge };
}
