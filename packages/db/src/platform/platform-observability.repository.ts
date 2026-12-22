import type {
  AdminAuditLogQuery,
  AdminJobQuery,
  AuditLogResource,
  ProcessingJobResource,
} from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface PlatformObservabilityRepository {
  listAuditLogs(params: AdminAuditLogQuery): Promise<{ data: AuditLogResource[]; total: number }>;
  listJobs(params: AdminJobQuery): Promise<{ data: ProcessingJobResource[]; total: number }>;
}

function jsonValue(value: unknown): ProcessingJobResource["payload"] {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => jsonValue(item));
  }
  if (typeof value === "object") {
    const result: Record<string, ProcessingJobResource["payload"]> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = jsonValue(item);
    }
    return result;
  }
  return null;
}

export type PlatformAuditRepository = Pick<PlatformObservabilityRepository, "listAuditLogs">;
export type PlatformJobRepository = Pick<PlatformObservabilityRepository, "listJobs">;

export function createPlatformAuditRepository(db: DatabaseClient): PlatformAuditRepository {
  return createPlatformObservabilityRepository(db);
}

export function createPlatformJobRepository(db: DatabaseClient): PlatformJobRepository {
  return createPlatformObservabilityRepository(db);
}

export function createPlatformObservabilityRepository(
  db: DatabaseClient,
): PlatformObservabilityRepository {
  return {
    async listAuditLogs(params) {
      const logs = await db.orm.public.AuditLog.select(
        "id",
        "organizationId",
        "actorId",
        "actorType",
        "action",
        "targetType",
        "targetId",
        "metadata",
        "ip",
        "createdAt",
      ).all();

      const search = params.search?.toLowerCase();
      const filtered = logs
        .filter(
          (log) =>
            params.organizationId === undefined || log.organizationId === params.organizationId,
        )
        .filter((log) => params.actorType === undefined || log.actorType === params.actorType)
        .filter((log) => params.action === undefined || log.action === params.action)
        .filter((log) => {
          if (!search) return true;
          return (
            log.action.toLowerCase().includes(search) ||
            (log.targetType?.toLowerCase().includes(search) ?? false) ||
            (log.targetId?.toLowerCase().includes(search) ?? false)
          );
        });

      const sorted = [...filtered].sort(
        (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
      );
      const page = params.page ?? 1;
      const cursorIndex =
        params.cursor === undefined ? -1 : sorted.findIndex((log) => log.id === params.cursor);
      const start =
        params.cursor === undefined
          ? (page - 1) * params.limit
          : cursorIndex >= 0
            ? cursorIndex + 1
            : 0;
      const take = params.cursor === undefined ? params.limit : params.limit + 1;
      const data = sorted.slice(start, start + take).map((log): AuditLogResource => ({
        id: log.id,
        organizationId: log.organizationId,
        actorId: log.actorId,
        actorType:
          log.actorType === "platform_admin" || log.actorType === "system" ? log.actorType : "user",
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        metadata:
          log.metadata && typeof log.metadata === "object"
            ? (log.metadata as AuditLogResource["metadata"])
            : null,
        ip: log.ip,
        createdAt: log.createdAt.toISOString(),
      }));

      return { data, total: filtered.length };
    },

    async listJobs(params) {
      const jobs = await db.orm.public.ProcessingJob.select(
        "id",
        "organizationId",
        "type",
        "status",
        "queueJobId",
        "entityType",
        "entityId",
        "attempts",
        "maxAttempts",
        "error",
        "payload",
        "result",
        "scheduledAt",
        "startedAt",
        "finishedAt",
        "createdAt",
        "updatedAt",
      ).all();

      const search = params.search?.toLowerCase();
      const filtered = jobs
        .filter((job) => params.status === undefined || job.status === params.status)
        .filter(
          (job) =>
            params.organizationId === undefined || job.organizationId === params.organizationId,
        )
        .filter((job) => params.type === undefined || job.type === params.type)
        .filter((job) => {
          if (!search) return true;
          return (
            job.type.toLowerCase().includes(search) ||
            job.status.toLowerCase().includes(search) ||
            (job.entityType?.toLowerCase().includes(search) ?? false) ||
            (job.entityId?.toLowerCase().includes(search) ?? false)
          );
        });

      const sorted = [...filtered].sort(
        (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
      );
      const page = params.page ?? 1;
      const cursorIndex =
        params.cursor === undefined ? -1 : sorted.findIndex((job) => job.id === params.cursor);
      const start =
        params.cursor === undefined
          ? (page - 1) * params.limit
          : cursorIndex >= 0
            ? cursorIndex + 1
            : 0;
      const take = params.cursor === undefined ? params.limit : params.limit + 1;
      const data = sorted.slice(start, start + take).map((job): ProcessingJobResource => ({
        id: job.id,
        organizationId: job.organizationId,
        type: job.type,
        status: job.status,
        queueJobId: job.queueJobId,
        entityType: job.entityType,
        entityId: job.entityId,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        error: job.error,
        payload: jsonValue(job.payload),
        result: jsonValue(job.result),
        scheduledAt: job.scheduledAt?.toISOString() ?? null,
        startedAt: job.startedAt?.toISOString() ?? null,
        finishedAt: job.finishedAt?.toISOString() ?? null,
        createdAt: job.createdAt.toISOString(),
        updatedAt: job.updatedAt.toISOString(),
      }));

      return { data, total: filtered.length };
    },
  };
}
