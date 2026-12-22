import type { PlatformOrganizationRepository } from "@sparkpilot/db";
import {
  paginate,
  type AdminOrganizationResource,
  type AdminOrganizationDetailResource,
  type AdminOrganizationListResult,
  type AdminOrganizationQuery,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";

export interface AdminOrganizationService {
  list(params: AdminOrganizationQuery): Promise<AdminOrganizationListResult>;
  get(organizationId: string): Promise<AdminOrganizationDetailResource>;
  restore(organizationId: string, actorId: string): Promise<AdminOrganizationResource>;
  suspend(organizationId: string, actorId: string): Promise<AdminOrganizationResource>;
  unsuspend(organizationId: string, actorId: string): Promise<AdminOrganizationResource>;
  purge(organizationId: string, actorId: string, confirmation: "PURGE"): Promise<void>;
}

export function createAdminOrganizationService(
  repository: PlatformOrganizationRepository,
): AdminOrganizationService {
  return {
    async list(params) {
      const result = await repository.listOrganizations(params);
      if (params.cursor !== undefined) {
        return paginate(result.data, params, {
          cursorFor: (organization) => organization.id,
        });
      }
      return paginate(result.data, params, {
        total: result.total,
      }) as AdminOrganizationListResult;
    },

    async get(organizationId) {
      const organization = await repository.findOrganization(organizationId);
      if (!organization) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      return organization;
    },

    async restore(organizationId, actorId) {
      const organization = await repository.restoreOrganizationByPlatformAdmin(
        organizationId,
        actorId,
      );
      if (!organization) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      return organization;
    },

    async suspend(organizationId, actorId) {
      const organization = await repository.suspendOrganizationByPlatformAdmin(
        organizationId,
        actorId,
      );
      if (!organization) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      return organization;
    },

    async unsuspend(organizationId, actorId) {
      const organization = await repository.unsuspendOrganizationByPlatformAdmin(
        organizationId,
        actorId,
      );
      if (!organization) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      return organization;
    },

    async purge(organizationId, actorId, confirmation) {
      if (confirmation !== "PURGE") {
        throw new AppError(
          400,
          "ORGANIZATION_PURGE_CONFIRMATION_REQUIRED",
          'Confirmation must be "PURGE"',
        );
      }
      const result = await repository.purgeOrganizationByPlatformAdmin(organizationId, actorId);
      if (result === "not_found") {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
      }
      if (result === "not_deleted") {
        throw new AppError(
          409,
          "ORGANIZATION_NOT_SOFT_DELETED",
          "Organization must be soft-deleted before purge",
        );
      }
    },
  };
}
