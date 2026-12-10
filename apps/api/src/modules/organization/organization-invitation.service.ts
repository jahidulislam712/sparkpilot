import { createHash, randomBytes } from "node:crypto";

import {
  OrganizationInvitationAccountExistsError,
  OrganizationInvitationAccountUnavailableError,
  OrganizationInvitationOrganizationUnavailableError,
  OrganizationInvitationRecipientMismatchError,
  OrganizationInvitationUnavailableError,
  OrganizationMemberAlreadyExistsError,
  PendingOrganizationInvitationExistsError,
  type OrganizationInvitationRepository,
} from "@sparkpilot/db";
import type {
  AcceptOrganizationInvitationInput,
  AcceptOrganizationInvitationResult,
  AcceptInvitationWithSignupInput,
  AcceptInvitationWithSignupResult,
  CreateOrganizationInvitationInput,
  OrganizationInvitationResource,
  PreviewOrganizationInvitationInput,
  PreviewOrganizationInvitationResult,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import type { Mailer } from "../../infrastructure/mailer.js";
import { organizationInvitationMessage } from "./organization-invitation.message.js";
import { hashPassword } from "../auth/password.js";
import type { AuthService } from "../auth/auth.service.js";

const INVITATION_TTL_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;

export interface InvitationService {
  create(
    organizationId: string,
    organizationName: string,
    invitedById: string,
    input: CreateOrganizationInvitationInput,
  ): Promise<OrganizationInvitationResource>;
  listPending(organizationId: string): Promise<OrganizationInvitationResource[]>;
  revoke(organizationId: string, invitationId: string): Promise<OrganizationInvitationResource>;
  accept(
    userId: string,
    input: AcceptOrganizationInvitationInput,
  ): Promise<AcceptOrganizationInvitationResult>;
  preview(input: PreviewOrganizationInvitationInput): Promise<PreviewOrganizationInvitationResult>;
  acceptWithSignup(
    input: AcceptInvitationWithSignupInput,
  ): Promise<AcceptInvitationWithSignupResult>;
}

interface InvitationServiceDependencies {
  repository: OrganizationInvitationRepository;
  mailer: Mailer;
  webAppUrl: string;
  auth?: Pick<AuthService, "createSessionForUser">;
}

function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function mapCreateError(error: unknown): never {
  if (error instanceof OrganizationMemberAlreadyExistsError) {
    throw new AppError(409, "MEMBER_ALREADY_EXISTS", "User is already a member");
  }
  if (error instanceof PendingOrganizationInvitationExistsError) {
    throw new AppError(409, "INVITATION_ALREADY_PENDING", "A pending invitation already exists");
  }
  if (error instanceof OrganizationInvitationOrganizationUnavailableError) {
    throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found");
  }
  throw error;
}

export function createInvitationService({
  repository,
  mailer,
  webAppUrl,
  auth,
}: InvitationServiceDependencies): InvitationService {
  return {
    async create(organizationId, organizationName, invitedById, input) {
      const token = randomBytes(32).toString("base64url");
      const now = new Date();
      let invitation: OrganizationInvitationResource;

      try {
        invitation = await repository.createInvitation({
          ...input,
          organizationId,
          invitedById,
          tokenHash: hashInvitationToken(token),
          expiresAt: new Date(now.getTime() + INVITATION_TTL_MILLISECONDS),
          now,
        });
      } catch (error) {
        mapCreateError(error);
      }

      await mailer.send({
        to: input.email,
        ...organizationInvitationMessage({
          token,
          webAppUrl,
          organizationName,
          role: input.role,
        }),
      });
      return invitation;
    },

    listPending(organizationId) {
      return repository.listPendingInvitations(organizationId, new Date());
    },

    async revoke(organizationId, invitationId) {
      const invitation = await repository.revokeInvitation(
        organizationId,
        invitationId,
        new Date(),
      );
      if (!invitation) {
        throw new AppError(404, "INVITATION_NOT_FOUND", "Pending invitation not found");
      }
      return invitation;
    },

    async accept(userId, input) {
      try {
        return await repository.acceptInvitation({
          tokenHash: hashInvitationToken(input.token),
          userId,
          now: new Date(),
        });
      } catch (error) {
        if (error instanceof OrganizationInvitationUnavailableError) {
          throw new AppError(400, "INVALID_INVITATION_TOKEN", "Invitation token is invalid");
        }
        if (error instanceof OrganizationInvitationRecipientMismatchError) {
          throw new AppError(
            403,
            "INVITATION_EMAIL_MISMATCH",
            "Invitation was sent to a different email address",
          );
        }
        if (error instanceof OrganizationInvitationAccountUnavailableError) {
          throw new AppError(
            403,
            "INVITATION_ACCOUNT_UNAVAILABLE",
            "A verified, active account is required to accept this invitation",
          );
        }
        if (error instanceof OrganizationMemberAlreadyExistsError) {
          throw new AppError(409, "MEMBER_ALREADY_EXISTS", "User is already a member");
        }
        throw error;
      }
    },

    async preview(input) {
      try {
        return await repository.previewInvitation({
          tokenHash: hashInvitationToken(input.token),
          now: new Date(),
        });
      } catch (error) {
        if (error instanceof OrganizationInvitationUnavailableError) {
          throw new AppError(410, "INVITATION_UNAVAILABLE", "Invitation is no longer available");
        }
        throw error;
      }
    },

    async acceptWithSignup(input) {
      try {
        const account = await repository.acceptInvitationWithSignup({
          tokenHash: hashInvitationToken(input.token),
          name: input.name,
          passwordHash: await hashPassword(input.password),
          now: new Date(),
        });

        if (!auth?.createSessionForUser) {
          throw new Error("Auth session creator is unavailable");
        }
        const session = await auth.createSessionForUser(account.user);
        return {
          ...session,
          organizationId: account.organizationId,
          role: account.role,
        };
      } catch (error) {
        if (error instanceof OrganizationInvitationUnavailableError) {
          throw new AppError(410, "INVITATION_UNAVAILABLE", "Invitation is no longer available");
        }
        if (error instanceof OrganizationInvitationAccountExistsError) {
          throw new AppError(
            409,
            "ACCOUNT_EXISTS",
            "An account already exists for this email. Log in to accept the invitation.",
          );
        }
        if (error instanceof OrganizationMemberAlreadyExistsError) {
          throw new AppError(409, "MEMBER_ALREADY_EXISTS", "User is already a member");
        }
        throw error;
      }
    },
  };
}
