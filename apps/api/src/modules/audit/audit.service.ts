import type { AuditRepository, RecordAuditLogInput } from "@sparkpilot/db";
import {
  paginate,
  type PagePaginatedResult,
  type OrganizationAuditLogQuery,
} from "@sparkpilot/shared";
import type { AuditLogResource } from "@sparkpilot/shared";

export interface AuditService {
  record(input: RecordAuditLogInput): Promise<AuditLogResource>;
  listForOrganization(
    organizationId: string,
    params: OrganizationAuditLogQuery,
  ): Promise<PagePaginatedResult<AuditLogResource>>;
}

export function createAuditService(repository: AuditRepository): AuditService {
  return {
    record(input) {
      return repository.record(input);
    },

    async listForOrganization(organizationId, params) {
      const page = params.page ?? 1;
      const limit = params.limit;
      const result = await repository.listForOrganization(organizationId, limit, page, params);
      return paginate(result.data, params, {
        total: result.total,
      }) as PagePaginatedResult<AuditLogResource>;
    },
  };
}
