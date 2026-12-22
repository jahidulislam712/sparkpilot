import { describe, expect, it, vi } from "vitest";

import type { PlatformOrganizationRepository } from "@sparkpilot/db";
import { OrgStatus } from "@sparkpilot/shared";

import { AppError } from "../../../src/errors/AppError.js";
import { createAdminOrganizationService } from "../../../src/modules/platform/platform-organization.service.js";

describe("AdminOrganizationService", () => {
  it("lists organizations with page pagination", async () => {
    const repository = {
      listOrganizations: vi.fn().mockResolvedValue({
        data: [
          {
            id: "org-1",
            name: "Analytical Engines",
            slug: "analytical-engines",
            status: OrgStatus.ACTIVE,
            createdAt: "2026-12-22T00:00:00.000Z",
            updatedAt: "2026-12-22T00:00:00.000Z",
            deletedAt: null,
          },
        ],
        total: 1,
      }),
      findOrganization: vi.fn(),
      restoreOrganizationByPlatformAdmin: vi.fn(),
      suspendOrganizationByPlatformAdmin: vi.fn(),
      unsuspendOrganizationByPlatformAdmin: vi.fn(),
      purgeOrganizationByPlatformAdmin: vi.fn(),
    } satisfies PlatformOrganizationRepository;
    const service = createAdminOrganizationService(repository);

    const result = await service.list({
      page: 1,
      limit: 20,
    });

    expect(repository.listOrganizations).toHaveBeenCalledWith({ page: 1, limit: 20 });
    expect(result).toMatchObject({
      data: [{ id: "org-1", name: "Analytical Engines" }],
      pagination: { mode: "page", page: 1, total: 1 },
    });
  });

  it("returns ORGANIZATION_NOT_FOUND for an unknown organization", async () => {
    const repository = {
      listOrganizations: vi.fn(),
      findOrganization: vi.fn().mockResolvedValue(null),
      restoreOrganizationByPlatformAdmin: vi.fn(),
      suspendOrganizationByPlatformAdmin: vi.fn(),
      unsuspendOrganizationByPlatformAdmin: vi.fn(),
      purgeOrganizationByPlatformAdmin: vi.fn(),
    } satisfies PlatformOrganizationRepository;
    const service = createAdminOrganizationService(repository);

    await expect(service.get("missing")).rejects.toMatchObject<AppError>({
      statusCode: 404,
      code: "ORGANIZATION_NOT_FOUND",
    });
  });

  it("restores a deleted organization for a platform admin", async () => {
    const restored = {
      id: "org-1",
      name: "Analytical Engines",
      slug: "analytical-engines",
      status: OrgStatus.ACTIVE,
      createdAt: "2026-12-22T00:00:00.000Z",
      updatedAt: "2026-12-22T00:00:00.000Z",
      deletedAt: null,
    };
    const repository = {
      listOrganizations: vi.fn(),
      findOrganization: vi.fn(),
      restoreOrganizationByPlatformAdmin: vi.fn().mockResolvedValue(restored),
      suspendOrganizationByPlatformAdmin: vi.fn(),
      unsuspendOrganizationByPlatformAdmin: vi.fn(),
      purgeOrganizationByPlatformAdmin: vi.fn(),
    } satisfies PlatformOrganizationRepository;
    const service = createAdminOrganizationService(repository);

    await expect(service.restore("org-1", "platform-user")).resolves.toEqual(restored);
    expect(repository.restoreOrganizationByPlatformAdmin).toHaveBeenCalledWith(
      "org-1",
      "platform-user",
    );
  });

  it("suspends and unsuspends an organization", async () => {
    const suspended = {
      id: "org-1",
      name: "Analytical Engines",
      slug: "analytical-engines",
      status: OrgStatus.SUSPENDED,
      createdAt: "2026-12-22T00:00:00.000Z",
      updatedAt: "2026-12-22T00:00:00.000Z",
      deletedAt: null,
    };
    const active = { ...suspended, status: OrgStatus.ACTIVE };
    const repository = {
      listOrganizations: vi.fn(),
      findOrganization: vi.fn(),
      restoreOrganizationByPlatformAdmin: vi.fn(),
      suspendOrganizationByPlatformAdmin: vi.fn().mockResolvedValue(suspended),
      unsuspendOrganizationByPlatformAdmin: vi.fn().mockResolvedValue(active),
      purgeOrganizationByPlatformAdmin: vi.fn(),
    } satisfies PlatformOrganizationRepository;
    const service = createAdminOrganizationService(repository);

    await expect(service.suspend("org-1", "platform-user")).resolves.toEqual(suspended);
    await expect(service.unsuspend("org-1", "platform-user")).resolves.toEqual(active);
  });

  it("requires soft deletion before purge", async () => {
    const repository = {
      listOrganizations: vi.fn(),
      findOrganization: vi.fn(),
      restoreOrganizationByPlatformAdmin: vi.fn(),
      suspendOrganizationByPlatformAdmin: vi.fn(),
      unsuspendOrganizationByPlatformAdmin: vi.fn(),
      purgeOrganizationByPlatformAdmin: vi.fn().mockResolvedValue("not_deleted"),
    } satisfies PlatformOrganizationRepository;
    const service = createAdminOrganizationService(repository);

    await expect(service.purge("org-1", "platform-user", "PURGE")).rejects.toMatchObject<AppError>({
      statusCode: 409,
      code: "ORGANIZATION_NOT_SOFT_DELETED",
    });
  });
});
