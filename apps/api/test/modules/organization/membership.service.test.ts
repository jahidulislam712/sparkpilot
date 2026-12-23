import {
  LastOrganizationOwnerError,
  OrganizationOwnershipRequiredError,
  type OrganizationMembershipRepository,
} from "@sparkpilot/db";
import { MemberRole } from "@sparkpilot/shared";
import { describe, expect, it, vi } from "vitest";

import { createMembershipService } from "../../../src/modules/organization/membership.service.js";

function createRepository(
  overrides: Partial<OrganizationMembershipRepository> = {},
): OrganizationMembershipRepository {
  return {
    listMembers: vi.fn().mockResolvedValue([]),
    changeRole: vi.fn().mockResolvedValue({
      userId: "user-2",
      role: MemberRole.ADMIN,
    }),
    removeMember: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe("membership service", () => {
  it("lists members with total metadata", async () => {
    const members = [
      {
        userId: "user-2",
        email: "agent@example.test",
        name: "Agent",
        role: MemberRole.AGENT,
        joinedAt: "2026-12-09T00:00:00.000Z",
      },
    ];
    const repository = createRepository({
      listMembers: vi.fn().mockResolvedValue(members),
    });
    const service = createMembershipService({ repository });

    await expect(service.list("org-1")).resolves.toEqual({
      data: members,
      meta: { total: 1 },
    });
  });

  it("changes an existing member role", async () => {
    const repository = createRepository();
    const service = createMembershipService({ repository });

    await expect(
      service.changeRole("org-1", "user-2", { role: MemberRole.ADMIN }),
    ).resolves.toEqual({ userId: "user-2", role: MemberRole.ADMIN });
  });

  it("maps missing members and last-owner guards to API errors", async () => {
    const missing = createMembershipService({
      repository: createRepository({ changeRole: vi.fn().mockResolvedValue(null) }),
    });
    await expect(
      missing.changeRole("org-1", "missing", { role: MemberRole.ADMIN }),
    ).rejects.toMatchObject({ statusCode: 404, code: "MEMBER_NOT_FOUND" });

    const lastOwner = createMembershipService({
      repository: createRepository({
        changeRole: vi.fn().mockRejectedValue(new LastOrganizationOwnerError()),
        removeMember: vi.fn().mockRejectedValue(new LastOrganizationOwnerError()),
      }),
    });
    await expect(
      lastOwner.changeRole("org-1", "owner", { role: MemberRole.ADMIN }),
    ).rejects.toMatchObject({ statusCode: 409, code: "LAST_OWNER_REQUIRED" });
    await expect(lastOwner.remove("org-1", "owner")).rejects.toMatchObject({
      statusCode: 409,
      code: "LAST_OWNER_REQUIRED",
    });
  });

  it("blocks ownership transfer by an account that is not an owner", async () => {
    const service = createMembershipService({
      repository: createRepository({
        changeRole: vi.fn().mockRejectedValue(new OrganizationOwnershipRequiredError()),
      }),
    });

    await expect(
      service.changeRole("org-1", "user-2", { role: MemberRole.OWNER }, "user-1"),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "ORGANIZATION_OWNER_REQUIRED",
    });
  });
});
