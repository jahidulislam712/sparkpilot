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

export function createOrganizationService(repository: OrganizationRepository): OrganizationService {
  return {
    async create(userId, input) {
      try {
        return await repository.createOrganization({ userId, ...input });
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
