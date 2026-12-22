import type {
  AdminOrganizationDetailResource,
  AdminOrganizationQuery,
  AdminOrganizationResource,
} from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface PlatformOrganizationRepository {
  listOrganizations(
    params: AdminOrganizationQuery,
  ): Promise<{ data: AdminOrganizationResource[]; total: number }>;
  findOrganization(organizationId: string): Promise<AdminOrganizationDetailResource | null>;
  restoreOrganizationByPlatformAdmin(
    organizationId: string,
    actorId: string,
  ): Promise<AdminOrganizationResource | null>;
  suspendOrganizationByPlatformAdmin(
    organizationId: string,
    actorId: string,
  ): Promise<AdminOrganizationResource | null>;
  unsuspendOrganizationByPlatformAdmin(
    organizationId: string,
    actorId: string,
  ): Promise<AdminOrganizationResource | null>;
  purgeOrganizationByPlatformAdmin(
    organizationId: string,
    actorId: string,
  ): Promise<"purged" | "not_found" | "not_deleted">;
}

export function createPlatformOrganizationRepository(
  db: DatabaseClient,
): PlatformOrganizationRepository {
  return {
    async listOrganizations(params) {
      const organizations = await db.orm.public.Organization.select(
        "id",
        "name",
        "slug",
        "status",
        "createdAt",
        "updatedAt",
        "deletedAt",
      ).all();

      const search = params.search?.toLowerCase();
      const filtered = organizations
        .filter((organization) => organization.deletedAt === null)
        .filter(
          (organization) => params.status === undefined || organization.status === params.status,
        )
        .filter((organization) => {
          if (!search) {
            return true;
          }
          return (
            organization.name.toLowerCase().includes(search) ||
            organization.slug.toLowerCase().includes(search)
          );
        });

      const sort = params.sort ?? "createdAt:desc";
      const separator = sort.lastIndexOf(":");
      const field = separator > 0 ? sort.slice(0, separator) : sort;
      const direction = separator > 0 && sort.slice(separator + 1) === "asc" ? 1 : -1;
      const allowedFields = new Set(["name", "slug", "status", "createdAt", "updatedAt"]);
      const sortField = allowedFields.has(field) ? field : "createdAt";

      const sorted = [...filtered].sort((left, right) => {
        const leftValue =
          sortField === "createdAt" || sortField === "updatedAt"
            ? left[sortField].getTime()
            : String(left[sortField as "name" | "slug" | "status"]).toLowerCase();
        const rightValue =
          sortField === "createdAt" || sortField === "updatedAt"
            ? right[sortField].getTime()
            : String(right[sortField as "name" | "slug" | "status"]).toLowerCase();
        if (typeof leftValue === "number" && typeof rightValue === "number") {
          return (leftValue - rightValue) * direction;
        }
        return String(leftValue).localeCompare(String(rightValue)) * direction;
      });

      const mapResource = (
        organization: (typeof organizations)[number],
      ): AdminOrganizationResource => ({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        status: organization.status,
        createdAt: organization.createdAt.toISOString(),
        updatedAt: organization.updatedAt.toISOString(),
        deletedAt: organization.deletedAt?.toISOString() ?? null,
      });

      if (params.cursor !== undefined) {
        const cursorIndex = sorted.findIndex((organization) => organization.id === params.cursor);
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
      };
    },

    async findOrganization(organizationId) {
      const organization = await db.orm.public.Organization.whereUnique({ id: organizationId })
        .select("id", "name", "slug", "status", "createdAt", "updatedAt", "deletedAt")
        .first();
      if (!organization || organization.deletedAt) {
        return null;
      }

      const memberships = await db.orm.public.Membership.where({ organizationId })
        .select("userId", "role", "createdAt")
        .all();
      const users = await Promise.all(
        memberships.map((membership) =>
          db.orm.public.User.whereUnique({ id: membership.userId })
            .select("id", "email", "name")
            .first(),
        ),
      );
      const members = memberships.flatMap((membership) => {
        const user = users.find((candidate) => candidate?.id === membership.userId);
        return user
          ? [
              {
                userId: user.id,
                email: user.email,
                name: user.name,
                role: membership.role,
                joinedAt: membership.createdAt.toISOString(),
              },
            ]
          : [];
      });

      const subscriptions = await db.orm.public.Subscription.where({ organizationId })
        .select(
          "plan",
          "status",
          "cancelAtPeriodEnd",
          "currentPeriodStart",
          "currentPeriodEnd",
          "trialEnd",
          "canceledAt",
          "endedAt",
          "createdAt",
        )
        .all();
      const liveSubscriptionStatuses = new Set([
        "INCOMPLETE",
        "TRIALING",
        "ACTIVE",
        "PAST_DUE",
        "UNPAID",
        "PAUSED",
      ]);
      const subscription = [...subscriptions]
        .filter((candidate) => liveSubscriptionStatuses.has(candidate.status))
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0];
      const usageRows = await db.orm.public.UsageRecord.where({ organizationId })
        .select("metric", "count", "periodStart")
        .all();
      const jobs = await db.orm.public.ProcessingJob.where({ organizationId }).select("id").all();

      return {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        status: "ACTIVE",
        createdAt: organization.createdAt.toISOString(),
        updatedAt: organization.updatedAt.toISOString(),
        deletedAt: null,
        members,
        plan: subscription
          ? {
              plan: subscription.plan,
              status: subscription.status,
              cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
              currentPeriodStart: subscription.currentPeriodStart.toISOString(),
              currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
              trialEnd: subscription.trialEnd?.toISOString() ?? null,
              canceledAt: subscription.canceledAt?.toISOString() ?? null,
              endedAt: subscription.endedAt?.toISOString() ?? null,
            }
          : null,
        usage: usageRows.map((usage) => ({
          metric: usage.metric,
          count: usage.count.toString(),
          periodStart: usage.periodStart.toISOString(),
        })),
        jobsCount: jobs.length,
      };
    },

    async restoreOrganizationByPlatformAdmin(organizationId, actorId) {
      return db.transaction(async (tx) => {
        const organization = await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id", "name", "slug", "status", "createdAt", "updatedAt", "deletedAt")
          .forUpdate()
          .first();
        if (!organization || !organization.deletedAt) {
          return null;
        }

        await tx.orm.public.Organization.whereUnique({ id: organizationId }).update({
          deletedAt: null,
          purgeAfter: null,
          status: "ACTIVE",
        });
        await tx.orm.public.AuditLog.create({
          organizationId,
          actorId,
          actorType: "platform_admin",
          action: "organization.restored",
          targetType: "organization",
          targetId: organizationId,
          metadata: { restoredBy: "platform_admin" },
          ip: null,
        });

        return {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          status: organization.status,
          createdAt: organization.createdAt.toISOString(),
          updatedAt: organization.updatedAt.toISOString(),
          deletedAt: null,
        };
      });
    },

    async suspendOrganizationByPlatformAdmin(organizationId, actorId) {
      return db.transaction(async (tx) => {
        const organization = await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id", "name", "slug", "status", "createdAt", "updatedAt", "deletedAt")
          .forUpdate()
          .first();
        if (!organization || organization.deletedAt) {
          return null;
        }

        if (organization.status !== "SUSPENDED") {
          await tx.orm.public.Organization.whereUnique({ id: organizationId }).update({
            status: "SUSPENDED",
          });
          await tx.orm.public.AuditLog.create({
            organizationId,
            actorId,
            actorType: "platform_admin",
            action: "organization.suspended",
            targetType: "organization",
            targetId: organizationId,
            metadata: { suspendedBy: "platform_admin" },
            ip: null,
          });
        }

        return {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          status: "SUSPENDED",
          createdAt: organization.createdAt.toISOString(),
          updatedAt: organization.updatedAt.toISOString(),
          deletedAt: null,
        };
      });
    },

    async unsuspendOrganizationByPlatformAdmin(organizationId, actorId) {
      return db.transaction(async (tx) => {
        const organization = await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id", "name", "slug", "status", "createdAt", "updatedAt", "deletedAt")
          .forUpdate()
          .first();
        if (!organization || organization.deletedAt) {
          return null;
        }

        if (organization.status !== "ACTIVE") {
          await tx.orm.public.Organization.whereUnique({ id: organizationId }).update({
            status: "ACTIVE",
          });
          await tx.orm.public.AuditLog.create({
            organizationId,
            actorId,
            actorType: "platform_admin",
            action: "organization.unsuspended",
            targetType: "organization",
            targetId: organizationId,
            metadata: { unsuspendedBy: "platform_admin" },
            ip: null,
          });
        }

        return {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          status: "ACTIVE",
          createdAt: organization.createdAt.toISOString(),
          updatedAt: organization.updatedAt.toISOString(),
          deletedAt: null,
        };
      });
    },

    async purgeOrganizationByPlatformAdmin(organizationId, actorId) {
      return db.transaction(async (tx) => {
        const organization = await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id", "deletedAt")
          .forUpdate()
          .first();
        if (!organization) {
          return "not_found";
        }
        if (!organization.deletedAt) {
          return "not_deleted";
        }

        await tx.orm.public.AuditLog.create({
          organizationId,
          actorId,
          actorType: "platform_admin",
          action: "organization.purged",
          targetType: "organization",
          targetId: organizationId,
          metadata: { purgedBy: "platform_admin" },
          ip: null,
        });
        await tx.orm.public.Organization.whereUnique({ id: organizationId }).delete();
        return "purged";
      });
    },
  };
}
