import type { PlatformAdminRepository } from "@sparkpilot/db";
import { PlatformRole } from "@sparkpilot/shared";
import type { RequestHandler } from "express";

import { AppError } from "../errors/AppError.js";

export function createRequirePlatformAdmin(repository: PlatformAdminRepository): RequestHandler {
  return async (request, _response, next) => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }

    const access = await repository.findPlatformAdminAccess(request.auth.userId);
    if (!access || access.disabledAt || access.platformRole !== PlatformRole.PLATFORM_ADMIN) {
      throw new AppError(
        403,
        "PLATFORM_ADMIN_REQUIRED",
        "Platform administrator access is required",
      );
    }

    next();
  };
}

export function requirePlatformAdmin(repository: PlatformAdminRepository): RequestHandler {
  return createRequirePlatformAdmin(repository);
}
