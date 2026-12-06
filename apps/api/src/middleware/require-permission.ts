import type { RequestHandler } from "express";

import { can, type Permission } from "@sparkpilot/shared";

import { AppError } from "../errors/AppError.js";

export function requirePermission(permission: Permission): RequestHandler {
  return (request, _response, next) => {
    const organization = request.org;
    if (!organization) {
      throw new AppError(
        403,
        "ORGANIZATION_CONTEXT_REQUIRED",
        "Organization access must be loaded before checking permissions",
      );
    }

    if (!can(organization.role, permission)) {
      throw new AppError(
        403,
        "PERMISSION_DENIED",
        "You do not have permission to perform this action",
      );
    }

    next();
  };
}
