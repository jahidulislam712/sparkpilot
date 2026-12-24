import { createHash } from "node:crypto";

import {
  OrganizationInvitationAccountExistsError,
  OrganizationInvitationRecipientMismatchError,
  OrganizationInvitationUnavailableError,
  type OrganizationInvitationRepository,
} from "@sparkpilot/db";
import { MemberRole } from "@sparkpilot/shared";
import { describe, expect, it, vi } from "vitest";

import { MailDeliveryError, type Mailer } from "../../../src/infrastructure/mailer.js";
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
    previewInvitation: vi.fn().mockResolvedValue({
      organizationName: "Support",
      email: "agent@example.test",
      accountExists: false,
      role: MemberRole.AGENT,
    }),
    acceptInvitationWithSignup: vi.fn().mockResolvedValue({
      user: { id: "user-1", email: "agent@example.test", name: "Agent" },
      organizationId: "org-1",
      role: MemberRole.AGENT,
    }),
    listMineInvitations: vi.fn().mockResolvedValue([]),
    acceptMineInvitation: vi.fn().mockResolvedValue({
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
  it("keeps invitation creation successful when email delivery fails", async () => {
    const repository = createRepository();
    const mailer: Mailer = {
      send: vi.fn().mockRejectedValue(new MailDeliveryError("Email provider request failed")),
    };
    const service = createInvitationService({
      repository,
      mailer,
      webAppUrl: "https://app.example.test",
    });

    await expect(
      service.create("org-1", "Support", "owner-1", {
        email: "agent@example.test",
        role: MemberRole.AGENT,
      }),
    ).resolves.toMatchObject({
      id: "invitation-1",
      email: "agent@example.test",
    });
  });

  it("previews valid invitations and maps unavailable tokens to 410", async () => {
    const repository = createRepository();
    const service = createInvitationService({
      repository,
      mailer: createMailer(),
      webAppUrl: "https://app.example.test",
    });

    await expect(service.preview({ token: "preview-token" })).resolves.toEqual({
      organizationName: "Support",
      email: "agent@example.test",
      accountExists: false,
      role: MemberRole.AGENT,
    });
    expect(repository.previewInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenHash: createHash("sha256").update("preview-token").digest("hex"),
      }),
    );

    vi.mocked(repository.previewInvitation).mockRejectedValue(
      new OrganizationInvitationUnavailableError(),
    );
    await expect(service.preview({ token: "missing" })).rejects.toMatchObject({
      statusCode: 410,
      code: "INVITATION_UNAVAILABLE",
    });
  });

  it("hashes signup password and token, creates a session, and returns the role", async () => {
    const repository = createRepository();
    const auth = {
      createSessionForUser: vi.fn().mockResolvedValue({
        user: { id: "user-1", email: "agent@example.test", name: "Agent" },
        accessToken: "access-token",
        tokenType: "Bearer",
        expiresIn: 900,
        refreshToken: "refresh-token",
        refreshTokenMaxAge: 30 * 24 * 60 * 60 * 1000,
      }),
    };
    const service = createInvitationService({
      repository,
      mailer: createMailer(),
      webAppUrl: "https://app.example.test",
      auth,
    });

    const result = await service.acceptWithSignup({
      token: "signup-token",
      name: "Agent",
      password: "correct password",
    });

    const signupInput = vi.mocked(repository.acceptInvitationWithSignup).mock.calls[0]?.[0];
    expect(signupInput?.tokenHash).toBe(createHash("sha256").update("signup-token").digest("hex"));
    expect(signupInput?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(auth.createSessionForUser).toHaveBeenCalledWith({
      id: "user-1",
      email: "agent@example.test",
      name: "Agent",
    });
    expect(result.organizationId).toBe("org-1");
    expect(result.role).toBe(MemberRole.AGENT);
  });

  it("maps existing signup account to conflict", async () => {
    const repository = createRepository({
      acceptInvitationWithSignup: vi
        .fn()
        .mockRejectedValue(new OrganizationInvitationAccountExistsError()),
    });
    const service = createInvitationService({
      repository,
      mailer: createMailer(),
      webAppUrl: "https://app.example.test",
      auth: {
        createSessionForUser: vi.fn(),
      },
    });

    await expect(
      service.acceptWithSignup({
        token: "signup-token",
        name: "Agent",
        password: "correct password",
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "ACCOUNT_EXISTS",
    });
  });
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
    const token = url ? new URL(url).hash.replace(/^#token=/, "") : null;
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

  it("lists verified-user invitations and hides unavailable invitations", async () => {
    const repository = createRepository({
      listMineInvitations: vi.fn().mockResolvedValue([
        {
          id: "invitation-1",
          organizationId: "org-1",
          organizationName: "Support",
          role: MemberRole.AGENT,
          expiresAt: "2026-12-16T00:00:00.000Z",
          createdAt: "2026-12-09T00:00:00.000Z",
        },
      ]),
    });
    const service = createInvitationService({
      repository,
      mailer: createMailer(),
      webAppUrl: "https://app.example.test",
    });

    await expect(service.listMine("user-1")).resolves.toHaveLength(1);
    expect(repository.listMineInvitations).toHaveBeenCalledWith("user-1", expect.any(Date));
  });

  it("maps another user's invitation id to 404", async () => {
    const service = createInvitationService({
      repository: createRepository({
        acceptMineInvitation: vi
          .fn()
          .mockRejectedValue(new OrganizationInvitationUnavailableError()),
      }),
      mailer: createMailer(),
      webAppUrl: "https://app.example.test",
    });

    await expect(service.acceptMine("user-1", "invitation-other")).rejects.toMatchObject({
      statusCode: 404,
      code: "INVITATION_NOT_FOUND",
    });
  });
});
