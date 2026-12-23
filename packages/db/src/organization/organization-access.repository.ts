import type { MemberRole } from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface OrganizationAccess {
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  role: MemberRole;
}

export interface OrganizationAccessRepository {
  findActiveOrganizationAccess(
    userId: string,
    organizationId: string,
  ): Promise<OrganizationAccess | null>;
  findOrganizationAccessStatus?(
    userId: string,
    organizationId: string,
  ): Promise<"none" | "active" | "suspended" | "deleted">;
}

export function createOrganizationAccessRepository(
  db: DatabaseClient,
): OrganizationAccessRepository {
  return {
    async findOrganizationAccessStatus(userId, organizationId) {
      const membership = await db.orm.public.Membership.where({
        userId,
        organizationId,
      })
        .select("role")
        .first();
      if (!membership) {
        return "none";
      }
      const organization = await db.orm.public.Organization.whereUnique({ id: organizationId })
        .select("status", "deletedAt")
        .first();
      if (!organization || organization.deletedAt) {
        return "deleted";
      }
      return organization.status === "SUSPENDED" ? "suspended" : "active";
    },
    async findActiveOrganizationAccess(userId, organizationId) {
      const membership = await db.orm.public.Membership.where({
        userId,
        organizationId,
      })
        .select("role")
        .first();

      if (!membership) {
        return null;
      }

      const organization = await db.orm.public.Organization.whereUnique({ id: organizationId })
        .select("id", "name", "slug", "status", "deletedAt")
        .first();

      if (!organization || organization.status !== "ACTIVE" || organization.deletedAt) {
        return null;
      }

      return {
        organization: {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
        },
        role: membership.role,
      };
    },
  };
}
