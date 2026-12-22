import type { RequestHandler } from "express";

import type { AdminUserParams, AdminUserQuery } from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import { getValidatedParams, getValidatedQuery } from "../../middleware/validate.js";
import type { AdminUserService } from "./platform-user.service.js";

export interface AdminUserController {
  list: RequestHandler;
  disable: RequestHandler;
  enable: RequestHandler;
  forceLogout: RequestHandler;
}

export function createAdminUserController(service: AdminUserService): AdminUserController {
  const list: RequestHandler = async (request, response) => {
    const query = getValidatedQuery<AdminUserQuery>(request);
    response.status(200).json(await service.list(query));
  };

  const disable: RequestHandler = async (request, response) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    const params = getValidatedParams<AdminUserParams>(request);
    response.status(200).json(await service.disable(params.id, request.auth.userId));
  };

  const enable: RequestHandler = async (request, response) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    const params = getValidatedParams<AdminUserParams>(request);
    response.status(200).json(await service.enable(params.id, request.auth.userId));
  };

  const forceLogout: RequestHandler = async (request, response) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    const params = getValidatedParams<AdminUserParams>(request);
    await service.forceLogout(params.id, request.auth.userId);
    response.status(204).send();
  };

  return { list, disable, enable, forceLogout };
}
