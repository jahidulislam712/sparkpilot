import type {
  AcceptOrganizationInvitationResult,
  CreateOrganizationInvitationInput,
  OrganizationInvitationResource,
} from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface CreateOrganizationInvitationRepositoryInput extends CreateOrganizationInvitationInput {
  organizationId: string;
  invitedById: string;
  tokenHash: string;
  expiresAt: Date;
  now: Date;
}

export interface AcceptOrganizationInvitationRepositoryInput {
  tokenHash: string;
  userId: string;
  now: Date;
}

export interface OrganizationInvitationRepository {
  createInvitation(
    input: CreateOrganizationInvitationRepositoryInput,
  ): Promise<OrganizationInvitationResource>;
  listPendingInvitations(
    organizationId: string,
    now: Date,
  ): Promise<OrganizationInvitationResource[]>;
  revokeInvitation(
    organizationId: string,
    invitationId: string,
    now: Date,
  ): Promise<OrganizationInvitationResource | null>;
  acceptInvitation(
    input: AcceptOrganizationInvitationRepositoryInput,
  ): Promise<AcceptOrganizationInvitationResult>;
}

export class OrganizationMemberAlreadyExistsError extends Error {
  constructor() {
    super("User is already a member of this organization");
    this.name = "OrganizationMemberAlreadyExistsError";
  }
}

export class PendingOrganizationInvitationExistsError extends Error {
  constructor() {
    super("A pending invitation already exists for this email");
    this.name = "PendingOrganizationInvitationExistsError";
  }
}

export class OrganizationInvitationUnavailableError extends Error {
  constructor() {
    super("Invitation is invalid, expired, revoked, or already accepted");
    this.name = "OrganizationInvitationUnavailableError";
  }
}

export class OrganizationInvitationRecipientMismatchError extends Error {
  constructor() {
    super("Invitation does not belong to this account");
    this.name = "OrganizationInvitationRecipientMismatchError";
  }
}

export class OrganizationInvitationAccountUnavailableError extends Error {
  constructor() {
    super("Account is unavailable for invitation acceptance");
    this.name = "OrganizationInvitationAccountUnavailableError";
  }
}

export class OrganizationInvitationOrganizationUnavailableError extends Error {
  constructor() {
    super("Organization is unavailable for invitations");
    this.name = "OrganizationInvitationOrganizationUnavailableError";
  }
}

function invitationResource(invitation: {
  id: string;
  email: string;
  role: OrganizationInvitationResource["role"];
  expiresAt: Date;
  createdAt: Date;
}): OrganizationInvitationResource {
  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    expiresAt: invitation.expiresAt.toISOString(),
    createdAt: invitation.createdAt.toISOString(),
  };
}

export function createOrganizationInvitationRepository(
  db: DatabaseClient,
): OrganizationInvitationRepository {
  return {
    async createInvitation(input) {
      return db.transaction(async (tx) => {
        const organization = await tx.orm.public.Organization.whereUnique({
          id: input.organizationId,
        })
          .select("status", "deletedAt")
          .forUpdate()
          .first();
        if (!organization || organization.status !== "ACTIVE" || organization.deletedAt) {
          throw new OrganizationInvitationOrganizationUnavailableError();
        }

        const user = await tx.orm.public.User.whereUnique({ email: input.email })
          .select("id")
          .first();
        if (user) {
          const membership = await tx.orm.public.Membership.where({
            userId: user.id,
            organizationId: input.organizationId,
          })
            .select("id")
            .first();
          if (membership) {
            throw new OrganizationMemberAlreadyExistsError();
          }
        }

        const existingInvitations = await tx.orm.public.Invitation.where({
          organizationId: input.organizationId,
          email: input.email,
          acceptedAt: null,
          revokedAt: null,
        })
          .select("expiresAt")
          .all();
        if (existingInvitations.some((invitation) => invitation.expiresAt > input.now)) {
          throw new PendingOrganizationInvitationExistsError();
        }

        const invitation = await tx.orm.public.Invitation.create({
          organizationId: input.organizationId,
          email: input.email,
          role: input.role,
          tokenHash: input.tokenHash,
          invitedById: input.invitedById,
          expiresAt: input.expiresAt,
        });
        return invitationResource(invitation);
      });
    },

    async listPendingInvitations(organizationId, now) {
      const invitations = await db.orm.public.Invitation.where({
        organizationId,
        acceptedAt: null,
        revokedAt: null,
      })
        .select("id", "email", "role", "expiresAt", "createdAt")
        .all();

      return invitations
        .filter((invitation) => invitation.expiresAt > now)
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .map(invitationResource);
    },

    async revokeInvitation(organizationId, invitationId, now) {
      return db.transaction(async (tx) => {
        const invitation = await tx.orm.public.Invitation.whereUnique({ id: invitationId })
          .select(
            "id",
            "organizationId",
            "email",
            "role",
            "expiresAt",
            "createdAt",
            "acceptedAt",
            "revokedAt",
          )
          .forUpdate()
          .first();

        if (
          !invitation ||
          invitation.organizationId !== organizationId ||
          invitation.expiresAt <= now ||
          invitation.acceptedAt ||
          invitation.revokedAt
        ) {
          return null;
        }

        await tx.orm.public.Invitation.whereUnique({ id: invitation.id }).update({
          revokedAt: now,
        });
        return invitationResource(invitation);
      });
    },

    async acceptInvitation(input) {
      return db.transaction(async (tx) => {
        const invitation = await tx.orm.public.Invitation.whereUnique({
          tokenHash: input.tokenHash,
        })
          .select("id", "organizationId", "email", "role", "expiresAt", "acceptedAt", "revokedAt")
          .forUpdate()
          .first();

        if (
          !invitation ||
          invitation.expiresAt <= input.now ||
          invitation.acceptedAt ||
          invitation.revokedAt
        ) {
          throw new OrganizationInvitationUnavailableError();
        }

        const organization = await tx.orm.public.Organization.whereUnique({
          id: invitation.organizationId,
        })
          .select("status", "deletedAt")
          .forUpdate()
          .first();
        if (!organization || organization.status !== "ACTIVE" || organization.deletedAt) {
          throw new OrganizationInvitationUnavailableError();
        }

        const user = await tx.orm.public.User.whereUnique({ id: input.userId })
          .select("email", "emailVerifiedAt", "disabledAt")
          .forUpdate()
          .first();
        if (!user || !user.emailVerifiedAt || user.disabledAt) {
          throw new OrganizationInvitationAccountUnavailableError();
        }
        if (user.email !== invitation.email) {
          throw new OrganizationInvitationRecipientMismatchError();
        }

        const membership = await tx.orm.public.Membership.where({
          userId: input.userId,
          organizationId: invitation.organizationId,
        })
          .select("id")
          .first();
        if (membership) {
          throw new OrganizationMemberAlreadyExistsError();
        }

        await tx.orm.public.Membership.create({
          userId: input.userId,
          organizationId: invitation.organizationId,
          role: invitation.role,
        });
        await tx.orm.public.Invitation.whereUnique({ id: invitation.id }).update({
          acceptedAt: input.now,
        });

        return {
          organizationId: invitation.organizationId,
          role: invitation.role,
        };
      });
    },
  };
}
