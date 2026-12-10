import type { PlatformRole } from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface PlatformAdminAccess {
  platformRole: PlatformRole;
  disabledAt: Date | null;
}

export class PlatformAdminUserNotFoundError extends Error {
  constructor() {
    super("Platform administrator email does not match an existing user");
    this.name = "PlatformAdminUserNotFoundError";
  }
}

export class PlatformAdminAlreadyExistsError extends Error {
  constructor() {
    super("A platform administrator already exists");
    this.name = "PlatformAdminAlreadyExistsError";
  }
}

export class PlatformAdminUserUnavailableError extends Error {
  constructor() {
    super("Platform administrator user must be enabled and have a verified email");
    this.name = "PlatformAdminUserUnavailableError";
  }
}

export interface PlatformAdminRepository {
  findPlatformAdminAccess(userId: string): Promise<PlatformAdminAccess | null>;
  bootstrapFirstPlatformAdmin(email: string): Promise<{ userId: string }>;
}

const PLATFORM_ADMIN_BOOTSTRAP_LOCK_NAMESPACE = 1397771057;
const PLATFORM_ADMIN_BOOTSTRAP_LOCK_ID = 1;

export function createPlatformAdminRepository(db: DatabaseClient): PlatformAdminRepository {
  return {
    async findPlatformAdminAccess(userId) {
      const user = await db.orm.public.User.whereUnique({ id: userId })
        .select("platformRole", "disabledAt")
        .first();

      if (!user) {
        return null;
      }
      return {
        platformRole: user.platformRole,
        disabledAt: user.disabledAt,
      };
    },

    async bootstrapFirstPlatformAdmin(email) {
      const normalizedEmail = email.trim().toLowerCase();
      return db.transaction(async (tx) => {
        const lock = tx.raw.sql`
          SELECT pg_advisory_xact_lock(
            ${PLATFORM_ADMIN_BOOTSTRAP_LOCK_NAMESPACE},
            ${PLATFORM_ADMIN_BOOTSTRAP_LOCK_ID}
          ) IS NULL AS locked
        `
          .returnsRow({ locked: "pg/bool@1" })
          .build();
        await tx.query(lock);

        const existingAdmin = await tx.orm.public.User.where({
          platformRole: "PLATFORM_ADMIN",
        })
          .select("id")
          .first();
        if (existingAdmin) {
          throw new PlatformAdminAlreadyExistsError();
        }

        const user = await tx.orm.public.User.whereUnique({ email: normalizedEmail })
          .select("id", "disabledAt", "emailVerifiedAt")
          .forUpdate()
          .first();
        if (!user) {
          throw new PlatformAdminUserNotFoundError();
        }
        if (user.disabledAt || !user.emailVerifiedAt) {
          throw new PlatformAdminUserUnavailableError();
        }

        await tx.orm.public.User.whereUnique({ id: user.id }).update({
          platformRole: "PLATFORM_ADMIN",
        });
        await tx.orm.public.AuditLog.create({
          organizationId: null,
          actorId: null,
          actorType: "system",
          action: "platform_admin.bootstrap",
          targetType: "user",
          targetId: user.id,
        });

        return { userId: user.id };
      });
    },
  };
}
