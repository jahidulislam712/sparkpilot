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
    } satisfies PlatformOrganizationRepository;
    const service = createAdminOrganizationService(repository);

    await expect(service.restore("org-1", "platform-user")).resolves.toEqual(restored);
    expect(repository.restoreOrganizationByPlatformAdmin).toHaveBeenCalledWith(
      "org-1",
      "platform-user",
    );
  });
});
