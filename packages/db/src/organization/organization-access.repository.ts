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
}

export function createOrganizationAccessRepository(
  db: DatabaseClient,
): OrganizationAccessRepository {
  return {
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
