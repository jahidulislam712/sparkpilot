import { LastOrganizationOwnerError, type OrganizationMembershipRepository } from "@sparkpilot/db";
import { MemberRole } from "@sparkpilot/shared";
import { describe, expect, it, vi } from "vitest";

import { createMembershipService } from "../../../src/modules/organization/membership.service.js";

function createRepository(
  overrides: Partial<OrganizationMembershipRepository> = {},
): OrganizationMembershipRepository {
  return {
    changeRole: vi.fn().mockResolvedValue({
      userId: "user-2",
      role: MemberRole.ADMIN,
    }),
    removeMember: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe("membership service", () => {
  it("changes an existing member role", async () => {
    const repository = createRepository();
    const service = createMembershipService(repository);

    await expect(
      service.changeRole("org-1", "user-2", { role: MemberRole.ADMIN }),
    ).resolves.toEqual({ userId: "user-2", role: MemberRole.ADMIN });
  });

  it("maps missing members and last-owner guards to API errors", async () => {
    const missing = createMembershipService(
      createRepository({ changeRole: vi.fn().mockResolvedValue(null) }),
    );
    await expect(
      missing.changeRole("org-1", "missing", { role: MemberRole.ADMIN }),
    ).rejects.toMatchObject({ statusCode: 404, code: "MEMBER_NOT_FOUND" });

    const lastOwner = createMembershipService(
      createRepository({
        changeRole: vi.fn().mockRejectedValue(new LastOrganizationOwnerError()),
        removeMember: vi.fn().mockRejectedValue(new LastOrganizationOwnerError()),
      }),
    );
    await expect(
      lastOwner.changeRole("org-1", "owner", { role: MemberRole.ADMIN }),
    ).rejects.toMatchObject({ statusCode: 409, code: "LAST_OWNER_REQUIRED" });
    await expect(lastOwner.remove("org-1", "owner")).rejects.toMatchObject({
      statusCode: 409,
      code: "LAST_OWNER_REQUIRED",
    });
  });
});
