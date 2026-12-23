import type { AuditLogResource, OrganizationAuditLogQuery } from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface RecordAuditLogInput {
  organizationId: string | null;
  actorId: string | null;
  actorType?: "user" | "platform_admin" | "system";
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, string | number | boolean | null> | null;
  ip?: string | null;
}

export interface AuditRepository {
  record(input: RecordAuditLogInput): Promise<AuditLogResource>;
  listForOrganization(
    organizationId: string,
    limit: number,
    page: number,
    filters?: OrganizationAuditLogQuery,
  ): Promise<{ data: AuditLogResource[]; total: number }>;
}

function auditResource(log: {
  id: string;
  organizationId: string | null;
  actorId: string | null;
  actorType: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: unknown;
  ip: string | null;
  createdAt: Date;
}): AuditLogResource {
  return {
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
        ? (log.metadata as Record<string, string | number | boolean | null>)
        : null,
    ip: log.ip,
    createdAt: log.createdAt.toISOString(),
  };
}

export function createAuditRepository(db: DatabaseClient): AuditRepository {
  return {
    async record(input) {
      const log = await db.orm.public.AuditLog.create({
        organizationId: input.organizationId,
        actorId: input.actorId,
        actorType: input.actorType ?? "user",
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata: input.metadata ?? null,
        ip: input.ip ?? null,
      });
      return auditResource(log);
    },

    async listForOrganization(organizationId, limit, page, filters) {
      const logs = await db.orm.public.AuditLog.where({ organizationId })
        .select(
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
        )
        .all();

      const filtered = logs.filter((log) => {
        if (filters?.action && !log.action.toLowerCase().includes(filters.action.toLowerCase())) {
          return false;
        }
        if (filters?.from && log.createdAt.getTime() < new Date(filters.from).getTime()) {
          return false;
        }
        if (filters?.to && log.createdAt.getTime() > new Date(filters.to).getTime()) {
          return false;
        }
        return true;
      });

      const sorted = filtered
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .slice((page - 1) * limit, page * limit)
        .map(auditResource);
      return { data: sorted, total: filtered.length };
    },
  };
}
