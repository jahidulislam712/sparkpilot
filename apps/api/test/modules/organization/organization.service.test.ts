import {
  DuplicateOrganizationSlugError,
  OrganizationLimitReachedError,
  type OrganizationRepository,
} from "@sparkpilot/db";
import { describe, expect, it, vi } from "vitest";

import {
  createOrganizationService,
  organizationSlug,
} from "../../../src/modules/organization/organization.service.js";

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
    softDeleteOrganization: vi.fn().mockResolvedValue("deleted"),
    restoreOrganizationByOwner: vi.fn().mockResolvedValue("restored"),
    leaveOrganization: vi.fn().mockResolvedValue("left"),
    listDeletedOrganizationsForOwner: vi.fn().mockResolvedValue({
      data: [],
      meta: { total: 0 },
    }),
    ...overrides,
  };
}

describe("organization service", () => {
  it("maps the organization limit to a conflict", async () => {
    const service = createOrganizationService(
      createRepositoryStub({
        createOrganization: vi.fn().mockRejectedValue(new OrganizationLimitReachedError()),
      }),
    );

    await expect(service.create("user-1", { name: "Too Many" })).rejects.toMatchObject({
      statusCode: 409,
      code: "ORGANIZATION_LIMIT_REACHED",
    });
  });

  it("maps duplicate slugs to a conflict", async () => {
    const repository = createRepositoryStub({
      createOrganization: vi.fn().mockRejectedValue(new DuplicateOrganizationSlugError()),
    });
    const service = createOrganizationService(repository);

    await expect(service.create("user-1", { name: "Analytical Engines" })).rejects.toMatchObject({
      statusCode: 409,
      code: "ORGANIZATION_SLUG_TAKEN",
    });
    expect(repository.createOrganization).toHaveBeenCalledTimes(5);
  });

  it("retries slug collisions with a random suffix", async () => {
    const organization = {
      id: "org-2",
      name: "Analytical Engines",
      slug: "analytical-engines-abcd",
    };
    const repository = createRepositoryStub({
      createOrganization: vi
        .fn()
        .mockRejectedValueOnce(new DuplicateOrganizationSlugError())
        .mockRejectedValueOnce(new DuplicateOrganizationSlugError())
        .mockResolvedValueOnce(organization),
    });
    const service = createOrganizationService(repository);

    await expect(service.create("user-1", { name: "Analytical Engines" })).resolves.toEqual(
      organization,
    );
    expect(repository.createOrganization).toHaveBeenCalledTimes(3);
    expect(repository.createOrganization).toHaveBeenNthCalledWith(1, {
      userId: "user-1",
      name: "Analytical Engines",
      slug: "analytical-engines",
    });
    for (const call of vi.mocked(repository.createOrganization).mock.calls.slice(1)) {
      expect(call[0].slug).toMatch(/^analytical-engines-[0-9a-f]{8}$/);
    }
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

  describe("organizationSlug", () => {
    it("generates normalized slugs", () => {
      expect(organizationSlug("  Café & Co  ")).toBe("cafe-co");
      expect(organizationSlug("Très Délicieux")).toBe("tres-delicieux");
      expect(organizationSlug("Analytical Engines")).toBe("analytical-engines");
    });

    it("generates deterministic slugs for the same name", () => {
      expect(organizationSlug("Same Name")).toBe("same-name");
      expect(organizationSlug("Same Name")).toBe("same-name");
    });

    it("uses a fallback when the name produces an empty slug", () => {
      expect(organizationSlug("")).toBe("organization");
      expect(organizationSlug("!!!")).toBe("organization");
    });

    it("handles reserved organization slugs", () => {
      // Assumes "admin" is included in RESERVED_SLUGS.
      expect(organizationSlug("admin")).toBe("admin-org");
    });

    it("does not exceed the maximum slug length", () => {
      expect(organizationSlug("Très Délicieux").length).toBeLessThanOrEqual(52);
    });
  });

  it("creates an organization with a generated slug", async () => {
    const repository = createRepositoryStub();
    const service = createOrganizationService(repository);

    await service.create("user-1", {
      name: "Analytical Engines",
    });

    expect(repository.createOrganization).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        name: "Analytical Engines",
        slug: "analytical-engines",
      }),
    );
  });

  it("maps organization delete and restore results", async () => {
    const repository = createRepositoryStub({
      softDeleteOrganization: vi.fn().mockResolvedValue("deleted"),
      restoreOrganizationByOwner: vi.fn().mockResolvedValue("restored"),
      findActiveOrganization: vi.fn().mockResolvedValue({
        id: "org-1",
        name: "Analytical Engines",
        slug: "analytical-engines",
      }),
    });
    const service = createOrganizationService(repository);

    await expect(service.delete("org-1", "user-1")).resolves.toBeUndefined();
    await expect(service.restore("org-1", "user-1")).resolves.toEqual({
      id: "org-1",
      name: "Analytical Engines",
      slug: "analytical-engines",
    });

    const expired = createOrganizationService(
      createRepositoryStub({
        restoreOrganizationByOwner: vi.fn().mockResolvedValue("expired"),
      }),
    );
    await expect(expired.restore("org-1", "user-1")).rejects.toMatchObject({
      statusCode: 410,
      code: "ORGANIZATION_RESTORE_WINDOW_EXPIRED",
    });
  });

  it("blocks leaving as the last owner and allows another member to leave", async () => {
    const lastOwner = createOrganizationService(
      createRepositoryStub({
        leaveOrganization: vi.fn().mockResolvedValue("last_owner"),
      }),
    );
    await expect(lastOwner.leave("org-1", "user-1")).rejects.toMatchObject({
      statusCode: 409,
      code: "LAST_OWNER_REQUIRED",
    });

    const member = createOrganizationService(createRepositoryStub());
    await expect(member.leave("org-1", "user-2")).resolves.toBeUndefined();
  });
});
