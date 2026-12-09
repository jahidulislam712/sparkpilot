import { randomBytes } from "node:crypto";

import { DuplicateOrganizationSlugError, type OrganizationRepository } from "@sparkpilot/db";
import type {
  CreateOrganizationInput,
  OrganizationMembershipResource,
  OrganizationResource,
  UpdateOrganizationInput,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";

export interface OrganizationListResult {
  data: OrganizationMembershipResource[];
  meta: { total: number };
}

export interface OrganizationService {
  create(userId: string, input: CreateOrganizationInput): Promise<OrganizationResource>;
  listMine(userId: string): Promise<OrganizationListResult>;
  get(organizationId: string): Promise<OrganizationResource>;
  update(organizationId: string, input: UpdateOrganizationInput): Promise<OrganizationResource>;
}

export function organizationSlug(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  return `${base || "organization"}-${randomBytes(6).toString("hex")}`;
}

export function createOrganizationService(repository: OrganizationRepository): OrganizationService {
  return {
    async create(userId, input) {
      try {
        return await repository.createOrganization({
          userId,
          name: input.name,
          slug: organizationSlug(input.name),
        });
      } catch (error) {
        if (error instanceof DuplicateOrganizationSlugError) {
          throw new AppError(409, "ORGANIZATION_SLUG_TAKEN", "Organization slug is already in use");
        }
        throw error;
      }
    },

    async listMine(userId) {
      const data = await repository.listOrganizationsForUser(userId);
      return { data, meta: { total: data.length } };
    },

    async get(organizationId) {
      const organization = await repository.findActiveOrganization(organizationId);
      if (!organization) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      return organization;
    },

    async update(organizationId, input) {
      try {
        const organization = await repository.updateOrganization(organizationId, input);
        if (!organization) {
          throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
        }
        return organization;
      } catch (error) {
        if (error instanceof DuplicateOrganizationSlugError) {
          throw new AppError(409, "ORGANIZATION_SLUG_TAKEN", "Organization slug is already in use");
        }
        throw error;
      }
    },
  };
}
