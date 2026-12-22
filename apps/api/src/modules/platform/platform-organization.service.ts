import type { PlatformOrganizationRepository } from "@sparkpilot/db";
import {
  paginate,
  type AdminOrganizationDetailResource,
  type AdminOrganizationListResult,
  type AdminOrganizationQuery,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";

export interface AdminOrganizationService {
  list(params: AdminOrganizationQuery): Promise<AdminOrganizationListResult>;
  get(organizationId: string): Promise<AdminOrganizationDetailResource>;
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
  };
}
