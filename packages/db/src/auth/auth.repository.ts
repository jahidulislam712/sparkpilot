import { MemberRole } from "@sparkpilot/shared";
import type { DatabaseClient } from "../../prisma/db.js";

export interface RegisterAccountInput {
  email: string;
  name: string;
  passwordHash: string;
  organizationName: string;
  organizationSlug: string;
  emailVerificationTokenHash: string;
  emailVerificationExpiresAt: Date;
}

export interface RegisteredAccount {
  user: { id: string; email: string; name: string; emailVerified: boolean };
  organization: { id: string; name: string; slug: string };
}

export interface UserWithPasswordHash {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
  disabledAt: Date | null;
}

export class InvalidEmailVerificationTokenError extends Error {
  constructor() {
    super("Email verification token is invalid");
    this.name = "InvalidEmailVerificationTokenError";
  }
}

export class ExpiredEmailVerificationTokenError extends Error {
  constructor() {
    super("Email verification token has expired");
    this.name = "ExpiredEmailVerificationTokenError";
  }
}

export class UsedEmailVerificationTokenError extends Error {
  constructor() {
    super("Email verification token has already been used");
    this.name = "UsedEmailVerificationTokenError";
  }
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("Email address is already registered");
    this.name = "DuplicateEmailError";
  }
}

function isDuplicateEmailError(error: unknown): boolean {
  const visited = new Set<object>();
  let current: unknown = error;

  while (typeof current === "object" && current !== null && !visited.has(current)) {
    visited.add(current);
    if (
      "sqlState" in current &&
      current.sqlState === "23505" &&
      "constraint" in current &&
      current.constraint === "User_email_key"
    ) {
      return true;
    }

    current = "cause" in current ? current.cause : undefined;
  }

  return false;
}

export interface AuthRepository {
  register(input: RegisterAccountInput): Promise<RegisteredAccount>;
  findUserByEmail(email: string): Promise<UserWithPasswordHash | null>;
  recordSuccessfulLogin(userId: string): Promise<boolean>;
  consumeEmailVerificationToken(tokenHash: string): Promise<void>;
}

export const createAuthRepository = (db: DatabaseClient): AuthRepository => {
  return {
    // user registration
    async register(input) {
      try {
        return await db.transaction(async (tx) => {
          // create user
          const user = await tx.orm.public.User.create({
            email: input.email,
            name: input.name,
            passwordHash: input.passwordHash,
          });

          // create organization
          const organization = await tx.orm.public.Organization.create({
            name: input.organizationName,
            slug: input.organizationSlug,
          });

          // create membership
          await tx.orm.public.Membership.create({
            userId: user.id,
            organizationId: organization.id,
            role: MemberRole.OWNER,
          });

          await tx.orm.public.EmailToken.create({
            userId: user.id,
            type: "VERIFY_EMAIL",
            tokenHash: input.emailVerificationTokenHash,
            expiresAt: input.emailVerificationExpiresAt,
          });

          return {
            user: { id: user.id, email: user.email, name: user.name, emailVerified: false },
            organization: { id: organization.id, name: organization.name, slug: organization.slug },
          };
        });
      } catch (error) {
        if (isDuplicateEmailError(error)) {
          throw new DuplicateEmailError();
        }
        throw error;
      }
    },

    // find user by email
    async findUserByEmail(email) {
      const user = await db.orm.public.User.whereUnique({ email })
        .select("id", "email", "name", "passwordHash", "emailVerifiedAt", "disabledAt")
        .first();

      return user ?? null;
    },

    async recordSuccessfulLogin(userId) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: userId })
          .select("emailVerifiedAt", "disabledAt")
          .forUpdate()
          .first();

        if (!user || !user.emailVerifiedAt || user.disabledAt) {
          return false;
        }

        await tx.orm.public.User.whereUnique({ id: userId }).update({
          lastLoginAt: new Date(),
        });
        return true;
      });
    },

    async consumeEmailVerificationToken(tokenHash) {
      await db.transaction(async (tx) => {
        const token = await tx.orm.public.EmailToken.whereUnique({ tokenHash })
          .select("id", "userId", "type", "expiresAt", "usedAt")
          .forUpdate()
          .first();

        if (!token || token.type !== "VERIFY_EMAIL") {
          throw new InvalidEmailVerificationTokenError();
        }
        if (token.usedAt) {
          throw new UsedEmailVerificationTokenError();
        }
        if (token.expiresAt.getTime() <= Date.now()) {
          throw new ExpiredEmailVerificationTokenError();
        }

        await tx.orm.public.EmailToken.whereUnique({ id: token.id }).update({
          usedAt: new Date(),
        });
        await tx.orm.public.User.whereUnique({ id: token.userId }).update({
          emailVerifiedAt: new Date(),
        });
      });
    },
  };
};
