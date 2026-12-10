import type {
  ChangeOrganizationMemberRoleInput,
  OrganizationMemberResource,
} from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface OrganizationMembershipRepository {
  changeRole(
    organizationId: string,
    userId: string,
    input: ChangeOrganizationMemberRoleInput,
  ): Promise<OrganizationMemberResource | null>;
  removeMember(organizationId: string, userId: string): Promise<boolean>;
}

export class LastOrganizationOwnerError extends Error {
  constructor() {
    super("The last organization owner cannot be removed or demoted");
    this.name = "LastOrganizationOwnerError";
  }
}

export function createOrganizationMembershipRepository(
  db: DatabaseClient,
): OrganizationMembershipRepository {
  return {
    async changeRole(organizationId, userId, input) {
      return db.transaction(async (tx) => {
        await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id")
          .forUpdate()
          .first();

        const target = await tx.orm.public.Membership.where({
          organizationId,
          userId,
        })
          .select("id", "role")
          .first();
        if (!target) {
          return null;
        }

        if (target.role === "OWNER" && input.role !== "OWNER") {
          const owners = await tx.orm.public.Membership.where({
            organizationId,
            role: "OWNER",
          })
            .select("id")
            .all();
          if (owners.length <= 1) {
            throw new LastOrganizationOwnerError();
          }
        }

        await tx.orm.public.Membership.whereUnique({ id: target.id }).update({
          role: input.role,
        });
        return { userId, role: input.role };
      });
    },

    async removeMember(organizationId, userId) {
      return db.transaction(async (tx) => {
        await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id")
          .forUpdate()
          .first();

        const target = await tx.orm.public.Membership.where({
          organizationId,
          userId,
        })
          .select("id", "role")
          .first();
        if (!target) {
          return false;
        }

        if (target.role === "OWNER") {
          const owners = await tx.orm.public.Membership.where({
            organizationId,
            role: "OWNER",
          })
            .select("id")
            .all();
          if (owners.length <= 1) {
            throw new LastOrganizationOwnerError();
          }
        }

        await tx.orm.public.Membership.where({ organizationId, userId }).delete();
        return true;
      });
    },
  };
}
