import type { AdminUserQuery, AdminUserResource, PlatformRole } from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface PlatformUserRepository {
  listUsers(params: AdminUserQuery): Promise<{ data: AdminUserResource[]; total: number }>;
  disableUserByPlatformAdmin(
    userId: string,
    actorId: string,
  ): Promise<AdminUserResource | "protected" | null>;
  enableUserByPlatformAdmin(userId: string, actorId: string): Promise<AdminUserResource | null>;
  revokeUserRefreshTokensByPlatformAdmin(
    userId: string,
    actorId: string,
  ): Promise<"logged_out" | "not_found" | "protected">;
}

export function createPlatformUserRepository(db: DatabaseClient): PlatformUserRepository {
  return {
    async listUsers(params) {
      const users = await db.orm.public.User.select(
        "id",
        "email",
        "name",
        "platformRole",
        "emailVerifiedAt",
        "disabledAt",
        "lastLoginAt",
        "createdAt",
        "updatedAt",
      ).all();

      const search = params.search?.toLowerCase();
      const filtered = users
        .filter((user) => {
          if (params.status === "disabled") {
            return user.disabledAt !== null;
          }
          if (params.status === "enabled") {
            return user.disabledAt === null;
          }
          return true;
        })
        .filter((user) => {
          if (!search) {
            return true;
          }
          return (
            user.email.toLowerCase().includes(search) || user.name.toLowerCase().includes(search)
          );
        });

      const sort = params.sort ?? "createdAt:desc";
      const separator = sort.lastIndexOf(":");
      const field = separator > 0 ? sort.slice(0, separator) : sort;
      const direction = separator > 0 && sort.slice(separator + 1) === "asc" ? 1 : -1;
      const allowedFields = new Set([
        "email",
        "name",
        "platformRole",
        "createdAt",
        "updatedAt",
        "lastLoginAt",
      ]);
      const sortField = allowedFields.has(field) ? field : "createdAt";

      const sorted = [...filtered].sort((left, right) => {
        let leftValue: number | string;
        let rightValue: number | string;
        if (sortField === "createdAt") {
          leftValue = left.createdAt.getTime();
          rightValue = right.createdAt.getTime();
        } else if (sortField === "updatedAt") {
          leftValue = left.updatedAt.getTime();
          rightValue = right.updatedAt.getTime();
        } else if (sortField === "lastLoginAt") {
          leftValue = left.lastLoginAt?.getTime() ?? 0;
          rightValue = right.lastLoginAt?.getTime() ?? 0;
        } else {
          leftValue = String(left[sortField as "email" | "name" | "platformRole"]).toLowerCase();
          rightValue = String(right[sortField as "email" | "name" | "platformRole"]).toLowerCase();
        }
        if (typeof leftValue === "number" && typeof rightValue === "number") {
          return (leftValue - rightValue) * direction;
        }
        return String(leftValue).localeCompare(String(rightValue)) * direction;
      });

      const mapResource = (user: (typeof users)[number]): AdminUserResource => ({
        id: user.id,
        email: user.email,
        name: user.name,
        platformRole: user.platformRole as PlatformRole,
        emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
        disabledAt: user.disabledAt?.toISOString() ?? null,
        lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      });

      if (params.cursor !== undefined) {
        const cursorIndex = sorted.findIndex((user) => user.id === params.cursor);
        const start = cursorIndex >= 0 ? cursorIndex + 1 : 0;
        return {
          data: sorted.slice(start, start + params.limit + 1).map(mapResource),
          total: filtered.length,
        };
      }

      const page = params.page ?? 1;
      const start = (page - 1) * params.limit;
      return {
        data: sorted.slice(start, start + params.limit).map(mapResource),
        total: filtered.length,
        users,
      };
    },

    async disableUserByPlatformAdmin(userId, actorId) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: userId })
          .select(
            "id",
            "email",
            "name",
            "platformRole",
            "emailVerifiedAt",
            "disabledAt",
            "lastLoginAt",
            "createdAt",
            "updatedAt",
          )
          .forUpdate()
          .first();
        if (!user) {
          return null;
        }
        if (user.platformRole === "PLATFORM_ADMIN") {
          return "protected";
        }

        const now = new Date();
        if (!user.disabledAt) {
          await tx.orm.public.User.whereUnique({ id: userId }).update({
            disabledAt: now,
          });
          await tx.orm.public.RefreshToken.where({
            userId,
            revokedAt: null,
          }).updateAll({ revokedAt: now });
          await tx.orm.public.AuditLog.create({
            organizationId: null,
            actorId,
            actorType: "platform_admin",
            action: "user.disabled",
            targetType: "user",
            targetId: userId,
            metadata: { disabledBy: "platform_admin" },
            ip: null,
          });
        }
        const disabledAt = user.disabledAt ?? now;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          platformRole: user.platformRole as PlatformRole,
          emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
          disabledAt: disabledAt.toISOString(),
          lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.disabledAt ? user.updatedAt.toISOString() : now.toISOString(),
        };
      });
    },

    async enableUserByPlatformAdmin(userId, actorId) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: userId })
          .select(
            "id",
            "email",
            "name",
            "platformRole",
            "emailVerifiedAt",
            "disabledAt",
            "lastLoginAt",
            "createdAt",
            "updatedAt",
          )
          .forUpdate()
          .first();
        if (!user) {
          return null;
        }

        const now = new Date();
        if (user.disabledAt) {
          await tx.orm.public.User.whereUnique({ id: userId }).update({
            disabledAt: null,
          });
          await tx.orm.public.AuditLog.create({
            organizationId: null,
            actorId,
            actorType: "platform_admin",
            action: "user.enabled",
            targetType: "user",
            targetId: userId,
            metadata: { enabledBy: "platform_admin" },
            ip: null,
          });
        }
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          platformRole: user.platformRole as PlatformRole,
          emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
          disabledAt: null,
          lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.disabledAt ? now.toISOString() : user.updatedAt.toISOString(),
        };
      });
    },

    async revokeUserRefreshTokensByPlatformAdmin(userId, actorId) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: userId })
          .select("id", "platformRole")
          .forUpdate()
          .first();
        if (!user) {
          return "not_found";
        }
        if (user.platformRole === "PLATFORM_ADMIN") {
          return "protected";
        }

        const now = new Date();
        await tx.orm.public.RefreshToken.where({
          userId,
          revokedAt: null,
        }).updateAll({ revokedAt: now });
        await tx.orm.public.AuditLog.create({
          organizationId: null,
          actorId,
          actorType: "platform_admin",
          action: "user.refresh_tokens_revoked",
          targetType: "user",
          targetId: userId,
          metadata: { revokedBy: "platform_admin" },
          ip: null,
        });
        return "logged_out";
      });
    },
  };
}
