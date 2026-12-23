import { z } from "zod";

import { paginationSchema, type PaginatedResult } from "./pagination.js";

export const AuditActorType = {
  USER: "user",
  PLATFORM_ADMIN: "platform_admin",
  SYSTEM: "system",
} as const;

export type AuditActorType = (typeof AuditActorType)[keyof typeof AuditActorType];

export interface AuditLogResource {
  id: string;
  organizationId: string | null;
  actorId: string | null;
  actorType: AuditActorType;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, string | number | boolean | null> | null;
  ip: string | null;
  createdAt: string;
}

export const organizationAuditLogQuerySchema = paginationSchema.extend({
  action: z.string().trim().min(1).max(200).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});

export type OrganizationAuditLogQuery = z.output<typeof organizationAuditLogQuerySchema>;

export const adminAuditLogQuerySchema = paginationSchema.extend({
  organizationId: z.string().trim().min(1).max(128).optional(),
  actorType: z
    .enum([AuditActorType.USER, AuditActorType.PLATFORM_ADMIN, AuditActorType.SYSTEM])
    .optional(),
  action: z.string().trim().min(1).max(200).optional(),
});

export type AdminAuditLogQuery = z.output<typeof adminAuditLogQuerySchema>;
export type AdminAuditLogListResult = PaginatedResult<AuditLogResource>;

export const JobStatus = {
  QUEUED: "QUEUED",
  RUNNING: "RUNNING",
  SUCCEEDED: "SUCCEEDED",
  FAILED: "FAILED",
  CANCELED: "CANCELED",
} as const;

export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];
export const ProcessingJobStatus = JobStatus;
export type ProcessingJobStatus = JobStatus;

export const JobType = {
  INGEST_DOCUMENT: "INGEST_DOCUMENT",
  SUMMARIZE_CONVERSATION: "SUMMARIZE_CONVERSATION",
  DETECT_KNOWLEDGE_GAPS: "DETECT_KNOWLEDGE_GAPS",
  SEND_NOTIFICATION: "SEND_NOTIFICATION",
  WEEKLY_DIGEST: "WEEKLY_DIGEST",
  PURGE_ORGANIZATION: "PURGE_ORGANIZATION",
} as const;

export type JobType = (typeof JobType)[keyof typeof JobType];

export const adminJobQuerySchema = paginationSchema.extend({
  status: z
    .enum([
      JobStatus.QUEUED,
      JobStatus.RUNNING,
      JobStatus.SUCCEEDED,
      JobStatus.FAILED,
      JobStatus.CANCELED,
    ])
    .optional(),
  organizationId: z.string().trim().min(1).max(128).optional(),
  type: z
    .enum([
      JobType.INGEST_DOCUMENT,
      JobType.SUMMARIZE_CONVERSATION,
      JobType.DETECT_KNOWLEDGE_GAPS,
      JobType.SEND_NOTIFICATION,
      JobType.WEEKLY_DIGEST,
      JobType.PURGE_ORGANIZATION,
    ])
    .optional(),
});

export type AdminJobQuery = z.output<typeof adminJobQuerySchema>;

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface ProcessingJobResource {
  id: string;
  organizationId: string | null;
  type: JobType;
  status: JobStatus;
  queueJobId: string | null;
  entityType: string | null;
  entityId: string | null;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  payload: JsonValue | null;
  result: JsonValue | null;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AdminJobResource = ProcessingJobResource;
export type AdminJobListResult = PaginatedResult<ProcessingJobResource>;
