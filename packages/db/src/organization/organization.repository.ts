import type {
  CreateOrganizationInput,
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
}

export class DuplicateOrganizationSlugError extends Error {
  constructor() {
    super("Organization slug is already in use");
    this.name = "DuplicateOrganizationSlugError";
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
  };
}
