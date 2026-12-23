import type {
  AcceptOrganizationInvitationResult,
  AcceptInvitationWithSignupAccountResult,
  CreateOrganizationInvitationInput,
  OrganizationInvitationResource,
  PendingOrganizationInvitationResource,
  PreviewOrganizationInvitationResult,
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

export interface AcceptInvitationWithSignupRepositoryInput {
  tokenHash: string;
  name: string;
  passwordHash: string;
  now: Date;
}

export interface PreviewOrganizationInvitationRepositoryInput {
  tokenHash: string;
  now: Date;
}

export interface AcceptMineOrganizationInvitationRepositoryInput {
  invitationId: string;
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
  previewInvitation(
    input: PreviewOrganizationInvitationRepositoryInput,
  ): Promise<PreviewOrganizationInvitationResult>;
  acceptInvitationWithSignup(
    input: AcceptInvitationWithSignupRepositoryInput,
  ): Promise<AcceptInvitationWithSignupAccountResult>;
  listMineInvitations(userId: string, now: Date): Promise<PendingOrganizationInvitationResource[]>;
  acceptMineInvitation(
    input: AcceptMineOrganizationInvitationRepositoryInput,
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

export class OrganizationInvitationAccountExistsError extends Error {
  constructor() {
    super("An account already exists for this invitation email");
    this.name = "OrganizationInvitationAccountExistsError";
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

function isPostgresConstraintError(error: unknown, constraint: string): boolean {
  const visited = new Set<object>();
  let current: unknown = error;

  while (typeof current === "object" && current !== null && !visited.has(current)) {
    visited.add(current);
    if (
      "sqlState" in current &&
      current.sqlState === "23505" &&
      "constraint" in current &&
      current.constraint === constraint
    ) {
      return true;
    }
    current = "cause" in current ? current.cause : undefined;
  }

  return false;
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

    async previewInvitation(input) {
      return db.transaction(async (tx) => {
        const invitation = await tx.orm.public.Invitation.whereUnique({
          tokenHash: input.tokenHash,
        })
          .select("organizationId", "email", "role", "expiresAt", "acceptedAt", "revokedAt")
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
          .select("name", "status", "deletedAt")
          .forUpdate()
          .first();
        if (!organization || organization.status !== "ACTIVE" || organization.deletedAt) {
          throw new OrganizationInvitationUnavailableError();
        }

        const user = await tx.orm.public.User.whereUnique({ email: invitation.email })
          .select("id")
          .first();

        return {
          organizationName: organization.name,
          email: invitation.email,
          accountExists: user !== null,
          role: invitation.role,
        };
      });
    },

    async acceptInvitationWithSignup(input) {
      try {
        return await db.transaction(async (tx) => {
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

          const existingUser = await tx.orm.public.User.whereUnique({ email: invitation.email })
            .select("id")
            .forUpdate()
            .first();
          if (existingUser) {
            throw new OrganizationInvitationAccountExistsError();
          }

          const user = await tx.orm.public.User.create({
            email: invitation.email,
            name: input.name,
            passwordHash: input.passwordHash,
            emailVerifiedAt: input.now,
          });

          await tx.orm.public.Membership.create({
            userId: user.id,
            organizationId: invitation.organizationId,
            role: invitation.role,
          });
          await tx.orm.public.Invitation.whereUnique({ id: invitation.id }).update({
            acceptedAt: input.now,
          });

          return {
            user: { id: user.id, email: user.email, name: user.name },
            organizationId: invitation.organizationId,
            role: invitation.role,
          };
        });
      } catch (error) {
        if (isPostgresConstraintError(error, "User_email_key")) {
          throw new OrganizationInvitationAccountExistsError();
        }
        if (isPostgresConstraintError(error, "Membership_userId_organizationId_key")) {
          throw new OrganizationMemberAlreadyExistsError();
        }
        throw error;
      }
    },

    async listMineInvitations(userId, now) {
      const user = await db.orm.public.User.whereUnique({ id: userId })
        .select("email", "emailVerifiedAt", "disabledAt")
        .first();
      if (!user || !user.emailVerifiedAt || user.disabledAt) {
        return [];
      }

      const invitations = await db.orm.public.Invitation.where({
        email: user.email,
        acceptedAt: null,
        revokedAt: null,
      })
        .select("id", "organizationId", "role", "expiresAt", "createdAt")
        .all();

      const pending: PendingOrganizationInvitationResource[] = [];
      for (const invitation of invitations) {
        if (invitation.expiresAt <= now) {
          continue;
        }
        const organization = await db.orm.public.Organization.whereUnique({
          id: invitation.organizationId,
        })
          .select("name", "status", "deletedAt")
          .first();
        if (!organization || organization.status !== "ACTIVE" || organization.deletedAt) {
          continue;
        }
        pending.push({
          id: invitation.id,
          organizationId: invitation.organizationId,
          organizationName: organization.name,
          role: invitation.role,
          expiresAt: invitation.expiresAt.toISOString(),
          createdAt: invitation.createdAt.toISOString(),
        });
      }
      return pending.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },

    async acceptMineInvitation(input) {
      return db.transaction(async (tx) => {
        const invitation = await tx.orm.public.Invitation.whereUnique({
          id: input.invitationId,
        })
          .select("id", "organizationId", "email", "role", "expiresAt", "acceptedAt", "revokedAt")
          .forUpdate()
          .first();

        const user = await tx.orm.public.User.whereUnique({ id: input.userId })
          .select("email", "emailVerifiedAt", "disabledAt")
          .forUpdate()
          .first();

        if (
          !invitation ||
          !user ||
          !user.emailVerifiedAt ||
          user.disabledAt ||
          user.email !== invitation.email ||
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
