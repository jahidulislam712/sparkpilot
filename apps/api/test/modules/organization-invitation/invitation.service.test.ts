import { createHash } from "node:crypto";

import {
  OrganizationInvitationRecipientMismatchError,
  type OrganizationInvitationRepository,
} from "@sparkpilot/db";
import { MemberRole } from "@sparkpilot/shared";
import { describe, expect, it, vi } from "vitest";

import type { Mailer } from "../../../src/infrastructure/mailer.js";
import { createInvitationService } from "../../../src/modules/organization/organization-invitation.service.js";

function createRepository(
  overrides: Partial<OrganizationInvitationRepository> = {},
): OrganizationInvitationRepository {
  return {
    createInvitation: vi.fn().mockResolvedValue({
      id: "invitation-1",
      email: "agent@example.test",
      role: MemberRole.AGENT,
      expiresAt: "2026-12-16T00:00:00.000Z",
      createdAt: "2026-12-09T00:00:00.000Z",
    }),
    listPendingInvitations: vi.fn().mockResolvedValue([]),
    revokeInvitation: vi.fn().mockResolvedValue(null),
    acceptInvitation: vi.fn().mockResolvedValue({
      organizationId: "org-1",
      role: MemberRole.AGENT,
    }),
    ...overrides,
  };
}

function createMailer(): Mailer {
  return { send: vi.fn().mockResolvedValue(undefined) };
}

describe("organization invitation service", () => {
  it("stores only token hash and sends expiring action link", async () => {
    const repository = createRepository();
    const mailer = createMailer();
    const service = createInvitationService({
      repository,
      mailer,
      webAppUrl: "https://app.example.test",
    });

    await service.create("org-1", "Support", "owner-1", {
      email: "agent@example.test",
      role: MemberRole.AGENT,
    });

    const input = vi.mocked(repository.createInvitation).mock.calls[0]?.[0];
    const message = vi.mocked(mailer.send).mock.calls[0]?.[0];
    expect(input).toBeDefined();
    expect(message).toBeDefined();
    if (!input || !message) {
      throw new Error("Invitation creation did not persist and send email");
    }

    const url = message.text.match(/Accept invitation: (https?:\/\/\S+)/)?.[1];
    const token = url ? new URL(url).searchParams.get("token") : null;
    expect(token).toBeTruthy();
    if (!token) {
      throw new Error("Invitation email did not contain an action token");
    }

    expect(input.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(input.tokenHash).not.toBe(token);
    expect(input.expiresAt.getTime() - input.now.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
    expect(message.to).toBe("agent@example.test");
  });

  it("maps invitation recipient mismatch to forbidden", async () => {
    const service = createInvitationService({
      repository: createRepository({
        acceptInvitation: vi
          .fn()
          .mockRejectedValue(new OrganizationInvitationRecipientMismatchError()),
      }),
      mailer: createMailer(),
      webAppUrl: "https://app.example.test",
    });

    await expect(service.accept("user-1", { token: "secret" })).rejects.toMatchObject({
      statusCode: 403,
      code: "INVITATION_EMAIL_MISMATCH",
    });
  });
});
