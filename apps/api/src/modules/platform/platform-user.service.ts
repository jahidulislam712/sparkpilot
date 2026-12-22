import type { PlatformUserRepository } from "@sparkpilot/db";
import {
  paginate,
  type AdminUserListResult,
  type AdminUserQuery,
  type AdminUserResource,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";

export interface AdminUserService {
  list(params: AdminUserQuery): Promise<AdminUserListResult>;
  disable(userId: string, actorId: string): Promise<AdminUserResource>;
  enable(userId: string, actorId: string): Promise<AdminUserResource>;
  forceLogout(userId: string, actorId: string): Promise<void>;
}

export function createAdminUserService(repository: PlatformUserRepository): AdminUserService {
  return {
    async list(params) {
      const result = await repository.listUsers(params);
      if (params.cursor !== undefined) {
        return paginate(result.data, params, {
          cursorFor: (user) => user.id,
        });
      }
      return paginate(result.data, params, {
        total: result.total,
      }) as AdminUserListResult;
    },

    async disable(userId, actorId) {
      const result = await repository.disableUserByPlatformAdmin(userId, actorId);
      if (result === null) {
        throw new AppError(404, "USER_NOT_FOUND", "User not found");
      }
      if (result === "protected") {
        throw new AppError(
          409,
          "PLATFORM_ADMIN_ACCOUNT_PROTECTED",
          "Platform administrator accounts cannot be disabled",
        );
      }
      return result;
    },

    async enable(userId, actorId) {
      const result = await repository.enableUserByPlatformAdmin(userId, actorId);
      if (result === null) {
        throw new AppError(404, "USER_NOT_FOUND", "User not found");
      }
      return result;
    },

    async forceLogout(userId, actorId) {
      const result = await repository.revokeUserRefreshTokensByPlatformAdmin(userId, actorId);
      if (result === "not_found") {
        throw new AppError(404, "USER_NOT_FOUND", "User not found");
      }
      if (result === "protected") {
        throw new AppError(
          409,
          "PLATFORM_ADMIN_ACCOUNT_PROTECTED",
          "Platform administrator sessions cannot be revoked by this action",
        );
      }
    },
  };
}
