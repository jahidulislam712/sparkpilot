import type { AuditRepository } from "@sparkpilot/db";
import { describe, expect, it, vi } from "vitest";

import { createAuditService } from "../../../src/modules/audit/audit.service.js";

describe("audit service", () => {
  it("records sensitive actions and paginates tenant audit logs", async () => {
    const resource = {
      id: "audit-1",
      organizationId: "org-1",
      actorId: "user-1",
      actorType: "user" as const,
      action: "member.role_changed",
      targetType: "user",
      targetId: "user-2",
      metadata: { role: "ADMIN" },
      ip: null,
      createdAt: "2026-12-10T00:00:00.000Z",
    };
    const repository = {
      record: vi.fn().mockResolvedValue(resource),
      listForOrganization: vi.fn().mockResolvedValue({ data: [resource], total: 1 }),
    } satisfies AuditRepository;
    const service = createAuditService(repository);

    await expect(
      service.record({
        organizationId: "org-1",
        actorId: "user-1",
        action: "member.role_changed",
        targetType: "user",
        targetId: "user-2",
        metadata: { role: "ADMIN" },
      }),
    ).resolves.toEqual(resource);
    await expect(
      service.listForOrganization("org-1", {
        page: 1,
        limit: 20,
        action: "member.role",
        from: "2026-12-01T00:00:00.000Z",
        to: "2026-12-31T23:59:59.000Z",
      }),
    ).resolves.toMatchObject({
      data: [resource],
      pagination: {
        mode: "page",
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    });
    expect(repository.listForOrganization).toHaveBeenCalledWith(
      "org-1",
      20,
      1,
      expect.objectContaining({ action: "member.role" }),
    );
  });
});
