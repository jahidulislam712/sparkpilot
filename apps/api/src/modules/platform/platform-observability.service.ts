import type { PlatformObservabilityRepository } from "@sparkpilot/db";
import {
  paginate,
  type AdminAuditLogQuery,
  type AdminAuditLogListResult,
  type AdminJobQuery,
  type AdminJobListResult,
  type AuditLogResource,
  type ProcessingJobResource,
} from "@sparkpilot/shared";

export interface AdminAuditService {
  list(params: AdminAuditLogQuery): Promise<AdminAuditLogListResult>;
}

export interface AdminJobService {
  list(params: AdminJobQuery): Promise<AdminJobListResult>;
}

export interface AdminObservabilityService {
  listAuditLogs(params: AdminAuditLogQuery): Promise<AdminAuditLogListResult>;
  listJobs(params: AdminJobQuery): Promise<AdminJobListResult>;
}

export function createAdminAuditService(
  repository: Pick<PlatformObservabilityRepository, "listAuditLogs">,
): AdminAuditService {
  return {
    async list(params) {
      const result = await repository.listAuditLogs(params);
      if (params.cursor !== undefined) {
        return paginate(result.data, params, {
          cursorFor: (log: AuditLogResource) => log.id,
        });
      }
      return paginate(result.data, params, { total: result.total }) as AdminAuditLogListResult;
    },
  };
}

export function createAdminJobService(
  repository: Pick<PlatformObservabilityRepository, "listJobs">,
): AdminJobService {
  return {
    async list(params) {
      const result = await repository.listJobs(params);
      if (params.cursor !== undefined) {
        return paginate(result.data, params, {
          cursorFor: (job: ProcessingJobResource) => job.id,
        });
      }
      return paginate(result.data, params, { total: result.total }) as AdminJobListResult;
    },
  };
}

export function createAdminObservabilityService(
  repository: PlatformObservabilityRepository,
): AdminObservabilityService {
  const audit = createAdminAuditService(repository);
  const jobs = createAdminJobService(repository);
  return {
    listAuditLogs: audit.list,
    listJobs: jobs.list,
  };
}
