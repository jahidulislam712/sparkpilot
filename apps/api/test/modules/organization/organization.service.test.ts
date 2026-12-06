import { DuplicateOrganizationSlugError, type OrganizationRepository } from "@sparkpilot/db";
import { describe, expect, it, vi } from "vitest";

import { createOrganizationService } from "../../../src/modules/organization/organization.service.js";

function createRepositoryStub(
  overrides: Partial<OrganizationRepository> = {},
): OrganizationRepository {
  return {
    createOrganization: vi.fn().mockResolvedValue({
      id: "org-1",
      name: "Analytical Engines",
      slug: "analytical-engines",
    }),
    listOrganizationsForUser: vi.fn().mockResolvedValue([]),
    findActiveOrganization: vi.fn().mockResolvedValue(null),
    updateOrganization: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

describe("organization service", () => {
  it("maps duplicate slugs to a conflict", async () => {
    const service = createOrganizationService(
      createRepositoryStub({
        createOrganization: vi.fn().mockRejectedValue(new DuplicateOrganizationSlugError()),
      }),
    );

    await expect(
      service.create("user-1", { name: "Analytical Engines", slug: "analytical-engines" }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "ORGANIZATION_SLUG_TAKEN",
    });
  });

  it("returns not found when organization is inactive or unavailable", async () => {
    const service = createOrganizationService(createRepositoryStub());

    await expect(service.get("org-1")).rejects.toMatchObject({
      statusCode: 404,
      code: "ORGANIZATION_NOT_FOUND",
    });
    await expect(service.update("org-1", { name: "Updated" })).rejects.toMatchObject({
      statusCode: 404,
      code: "ORGANIZATION_NOT_FOUND",
    });
  });
});
