import type {
  CreateOrganizationInput,
  DeletedOrganizationListResult,
  DeletedOrganizationResource,
  OrganizationMembershipResource,
  OrganizationResource,
  UpdateOrganizationInput,
} from "@sparkpilot/shared";
import { MemberRole } from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface CreateOrganizationRepositoryInput extends CreateOrganizationInput {
  userId: string;
  slug: string;
}

export interface OrganizationRepository {
  createOrganization(input: CreateOrganizationRepositoryInput): Promise<OrganizationResource>;
  listOrganizationsForUser(userId: string): Promise<OrganizationMembershipResource[]>;
  findActiveOrganization(organizationId: string): Promise<OrganizationResource | null>;
  updateOrganization(
    organizationId: string,
    input: UpdateOrganizationInput,
  ): Promise<OrganizationResource | null>;
  softDeleteOrganization(
    organizationId: string,
    actorId: string,
  ): Promise<"deleted" | "not_found" | "not_owner">;
  restoreOrganizationByOwner(
    organizationId: string,
    actorId: string,
  ): Promise<"restored" | "not_found" | "not_owner" | "expired">;
  leaveOrganization(
    organizationId: string,
    userId: string,
  ): Promise<"left" | "not_member" | "last_owner">;
  listDeletedOrganizationsForOwner(ownerId: string): Promise<DeletedOrganizationListResult>;
}

export class DuplicateOrganizationSlugError extends Error {
  constructor() {
    super("Organization slug is already in use");
    this.name = "DuplicateOrganizationSlugError";
  }
}

export class OrganizationLimitReachedError extends Error {
  constructor() {
    super("Organization limit reached");
    this.name = "OrganizationLimitReachedError";
  }
}

function isDuplicateOrganizationSlugError(error: unknown): boolean {
  const visited = new Set<object>();
  let current: unknown = error;

  while (typeof current === "object" && current !== null && !visited.has(current)) {
    visited.add(current);
    if (
      "sqlState" in current &&
      current.sqlState === "23505" &&
      "constraint" in current &&
      current.constraint === "Organization_slug_key"
    ) {
      return true;
    }

    current = "cause" in current ? current.cause : undefined;
  }

  return false;
}

async function findActiveOrganization(
  db: DatabaseClient,
  organizationId: string,
): Promise<OrganizationResource | null> {
  const organization = await db.orm.public.Organization.whereUnique({ id: organizationId })
    .select("id", "name", "slug", "status", "deletedAt")
    .first();

  if (!organization || organization.status !== "ACTIVE" || organization.deletedAt) {
    return null;
  }

  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
  };
}

export function createOrganizationRepository(db: DatabaseClient): OrganizationRepository {
  return {
    async createOrganization(input) {
      try {
        return await db.transaction(async (tx) => {
          const ownedMemberships = await tx.orm.public.Membership.where({
            userId: input.userId,
            role: MemberRole.OWNER,
          })
            .select("organizationId")
            .all();
          const ownedOrganizations = await Promise.all(
            ownedMemberships.map(async (membership) =>
              tx.orm.public.Organization.whereUnique({ id: membership.organizationId })
                .select("status", "deletedAt")
                .first(),
            ),
          );
          const activeOwnedOrganizations = ownedOrganizations.filter(
            (organization) =>
              organization !== null && organization.status === "ACTIVE" && !organization.deletedAt,
          );
          if (activeOwnedOrganizations.length >= 5) {
            throw new OrganizationLimitReachedError();
          }

          const organization = await tx.orm.public.Organization.create({
            name: input.name,
            slug: input.slug,
          });
          await tx.orm.public.Membership.create({
            userId: input.userId,
            organizationId: organization.id,
            role: MemberRole.OWNER,
          });

          return {
            id: organization.id,
            name: organization.name,
            slug: organization.slug,
          };
        });
      } catch (error) {
        if (isDuplicateOrganizationSlugError(error)) {
          throw new DuplicateOrganizationSlugError();
        }
        throw error;
      }
    },

    async listOrganizationsForUser(userId) {
      const memberships = await db.orm.public.Membership.where({ userId })
        .select("organizationId", "role")
        .all();
      const results = await Promise.all(
        memberships.map(async (membership) => {
          const organization = await findActiveOrganization(db, membership.organizationId);
          return organization ? { ...organization, role: membership.role } : null;
        }),
      );

      return results
        .filter((organization): organization is OrganizationMembershipResource => !!organization)
        .sort((left, right) => left.name.localeCompare(right.name));
    },

    findActiveOrganization(organizationId) {
      return findActiveOrganization(db, organizationId);
    },

    async updateOrganization(organizationId, input) {
      try {
        return await db.transaction(async (tx) => {
          const existing = await tx.orm.public.Organization.whereUnique({ id: organizationId })
            .select("id", "name", "slug", "status", "deletedAt")
            .forUpdate()
            .first();

          if (!existing || existing.status !== "ACTIVE" || existing.deletedAt) {
            return null;
          }

          await tx.orm.public.Organization.whereUnique({ id: organizationId }).update({
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.slug !== undefined ? { slug: input.slug } : {}),
          });

          return {
            id: existing.id,
            name: input.name ?? existing.name,
            slug: input.slug ?? existing.slug,
          };
        });
      } catch (error) {
        if (isDuplicateOrganizationSlugError(error)) {
          throw new DuplicateOrganizationSlugError();
        }
        throw error;
      }
    },

    async softDeleteOrganization(organizationId, actorId) {
      return db.transaction(async (tx) => {
        const membership = await tx.orm.public.Membership.where({
          organizationId,
          userId: actorId,
        })
          .select("role")
          .first();
        if (!membership) {
          return "not_found";
        }
        if (membership.role !== "OWNER") {
          return "not_owner";
        }

        const organization = await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id", "name", "slug", "status", "deletedAt")
          .forUpdate()
          .first();
        if (!organization || organization.status !== "ACTIVE" || organization.deletedAt) {
          return "not_found";
        }

        const deletedAt = new Date();
        const purgeAfter = new Date(deletedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
        await tx.orm.public.Organization.whereUnique({ id: organizationId }).update({
          deletedAt,
          purgeAfter,
        });
        await tx.orm.public.AuditLog.create({
          organizationId,
          actorId,
          actorType: "user",
          action: "organization.deleted",
          targetType: "organization",
          targetId: organizationId,
          metadata: { purgeAfter: purgeAfter.toISOString() },
          ip: null,
        });
        return "deleted";
      });
    },

    async restoreOrganizationByOwner(organizationId, actorId) {
      return db.transaction(async (tx) => {
        const membership = await tx.orm.public.Membership.where({
          organizationId,
          userId: actorId,
        })
          .select("role")
          .first();
        if (!membership) {
          return "not_found";
        }
        if (membership.role !== "OWNER") {
          return "not_owner";
        }

        const organization = await tx.orm.public.Organization.whereUnique({ id: organizationId })
          .select("id", "status", "deletedAt", "purgeAfter")
          .forUpdate()
          .first();
        if (!organization || !organization.deletedAt) {
          return "not_found";
        }
        if (organization.purgeAfter && organization.purgeAfter.getTime() <= Date.now()) {
          return "expired";
        }

        await tx.orm.public.Organization.whereUnique({ id: organizationId }).update({
          deletedAt: null,
          purgeAfter: null,
        });
        await tx.orm.public.AuditLog.create({
          organizationId,
          actorId,
          actorType: "user",
          action: "organization.restored",
          targetType: "organization",
          targetId: organizationId,
          metadata: { restoredBy: "owner" },
          ip: null,
        });
        return "restored";
      });
    },

    async leaveOrganization(organizationId, userId) {
      return db.transaction(async (tx) => {
        const membership = await tx.orm.public.Membership.where({
          organizationId,
          userId,
        })
          .select("role")
          .first();
        if (!membership) {
          return "not_member";
        }
        if (membership.role === MemberRole.OWNER) {
          const owners = await tx.orm.public.Membership.where({
            organizationId,
            role: MemberRole.OWNER,
          })
            .select("id")
            .all();
          if (owners.length <= 1) {
            return "last_owner";
          }
        }

        await tx.orm.public.Membership.where({
          organizationId,
          userId,
        }).delete();
        await tx.orm.public.AuditLog.create({
          organizationId,
          actorId: userId,
          actorType: "user",
          action: "member.left",
          targetType: "organization",
          targetId: organizationId,
          metadata: {},
          ip: null,
        });
        return "left";
      });
    },

    async listDeletedOrganizationsForOwner(ownerId) {
      const memberships = await db.orm.public.Membership.where({
        userId: ownerId,
        role: MemberRole.OWNER,
      })
        .select("organizationId")
        .all();
      const now = Date.now();
      const organizations: DeletedOrganizationResource[] = [];

      for (const membership of memberships) {
        const organization = await db.orm.public.Organization.whereUnique({
          id: membership.organizationId,
        })
          .select("id", "name", "slug", "deletedAt", "purgeAfter")
          .first();
        if (
          organization?.deletedAt &&
          organization.purgeAfter &&
          organization.purgeAfter.getTime() > now
        ) {
          organizations.push({
            id: organization.id,
            name: organization.name,
            slug: organization.slug,
            deletedAt: organization.deletedAt.toISOString(),
            purgeAfter: organization.purgeAfter.toISOString(),
          });
        }
      }

      organizations.sort((left, right) => left.deletedAt.localeCompare(right.deletedAt));
      return { data: organizations, meta: { total: organizations.length } };
    },
  };
}
