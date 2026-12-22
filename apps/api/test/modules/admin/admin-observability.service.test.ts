import { describe, expect, it, vi } from "vitest";

import type { PlatformObservabilityRepository } from "@sparkpilot/db";
import { JobStatus } from "@sparkpilot/shared";

import { createAdminObservabilityService } from "../../../src/modules/platform/platform-observability.service.js";

describe("AdminObservabilityService", () => {
  it("lists platform audit logs with page pagination", async () => {
    const repository = {
      listAuditLogs: vi.fn().mockResolvedValue({
        data: [
          {
            id: "audit-1",
            organizationId: null,
            actorId: "admin-1",
            actorType: "platform_admin" as const,
            action: "platform.org.suspend",
            targetType: "organization",
            targetId: "org-1",
            metadata: null,
            ip: null,
            createdAt: "2026-12-22T00:00:00.000Z",
          },
        ],
        total: 1,
      }),
      listJobs: vi.fn(),
    } satisfies PlatformObservabilityRepository;
    const service = createAdminObservabilityService(repository);

    const result = await service.listAuditLogs({
      page: 1,
      limit: 20,
      actorType: "platform_admin",
    });

    expect(repository.listAuditLogs).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      actorType: "platform_admin",
    });
    expect(result).toMatchObject({
      data: [{ id: "audit-1", action: "platform.org.suspend" }],
      pagination: { mode: "page", page: 1, total: 1 },
    });
  });

  it("filters processing jobs by status", async () => {
    const repository = {
      listAuditLogs: vi.fn(),
      listJobs: vi.fn().mockResolvedValue({
        data: [
          {
            id: "job-1",
            organizationId: "org-1",
            type: "INGEST_DOCUMENT" as const,
            status: JobStatus.FAILED,
            queueJobId: "queue-1",
            entityType: "document",
            entityId: "document-1",
            attempts: 3,
            maxAttempts: 3,
            error: "Parse failed",
            payload: null,
            result: null,
            scheduledAt: null,
            startedAt: "2026-12-22T00:00:00.000Z",
            finishedAt: "2026-12-22T00:01:00.000Z",
            createdAt: "2026-12-22T00:00:00.000Z",
            updatedAt: "2026-12-22T00:01:00.000Z",
          },
        ],
        total: 1,
      }),
    } satisfies PlatformObservabilityRepository;
    const service = createAdminObservabilityService(repository);

    const result = await service.listJobs({
      page: 1,
      limit: 20,
      status: JobStatus.FAILED,
    });

    expect(repository.listJobs).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      status: JobStatus.FAILED,
    });
    expect(result).toMatchObject({
      data: [{ id: "job-1", status: JobStatus.FAILED }],
      pagination: { mode: "page", page: 1, total: 1 },
    });
  });
});
