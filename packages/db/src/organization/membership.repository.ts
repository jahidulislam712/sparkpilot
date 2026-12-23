import type {
  ChangeOrganizationMemberRoleInput,
  OrganizationMemberListResource,
  OrganizationMemberResource,
} from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface OrganizationMembershipRepository {
  listMembers(organizationId: string): Promise<OrganizationMemberListResource[]>;
  changeRole(
    organizationId: string,
    userId: string,
    input: ChangeOrganizationMemberRoleInput,
    actorId?: string,
  ): Promise<OrganizationMemberResource | null>;
  removeMember(organizationId: string, userId: string): Promise<boolean>;
}

export class LastOrganizationOwnerError extends Error {
  constructor() {
    super("The last organization owner cannot be removed or demoted");
    this.name = "LastOrganizationOwnerError";
  }
}

export class OrganizationOwnershipRequiredError extends Error {
  constructor() {
    super("Only the organization owner can transfer ownership");
    this.name = "OrganizationOwnershipRequiredError";
  }
}

export function createOrganizationMembershipRepository(
  db: DatabaseClient,
): OrganizationMembershipRepository {
  return {
    async listMembers(organizationId) {
      const memberships = await db.orm.public.Membership.where({ organizationId })
        .select("userId", "role", "createdAt")
        .all();

      const members = await Promise.all(
        memberships.map(async (membership) => {
          const user = await db.orm.public.User.whereUnique({ id: membership.userId })
            .select("id", "email", "name")
            .first();
          if (!user) {
            return null;
          }
          return {
            userId: user.id,
            email: user.email,
            name: user.name,
            role: membership.role,
            joinedAt: membership.createdAt.toISOString(),
          };
        }),
      );

      return members
        .filter((member): member is OrganizationMemberListResource => member !== null)
        .sort((left, right) => left.name.localeCompare(right.name));
    },

    async changeRole(organizationId, userId, input, actorId) {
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

        if (input.role === "OWNER") {
          if (!actorId) {
            throw new OrganizationOwnershipRequiredError();
          }
          const actor = await tx.orm.public.Membership.where({
            organizationId,
            userId: actorId,
          })
            .select("id", "role")
            .first();
          if (!actor || actor.role !== "OWNER") {
            throw new OrganizationOwnershipRequiredError();
          }
          if (actorId !== userId) {
            await tx.orm.public.Membership.whereUnique({ id: actor.id }).update({
              role: "ADMIN",
            });
          }
          await tx.orm.public.Membership.whereUnique({ id: target.id }).update({
            role: "OWNER",
          });
          return { userId, role: "OWNER" };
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
