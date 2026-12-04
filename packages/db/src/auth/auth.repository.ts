import { MemberRole } from "@sparkpilot/shared";
import type { DatabaseClient } from "../../prisma/db.js";

export interface RegisterAccountInput {
  email: string;
  name: string;
  passwordHash: string;
  organizationName: string;
  organizationSlug: string;
}

export interface RegisteredAccount {
  user: { id: string; email: string; name: string };
  organization: { id: string; name: string; slug: string };
}

export interface UserWithPasswordHash {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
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

          return {
            user: { id: user.id, email: user.email, name: user.name },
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
        .select("id", "email", "name", "passwordHash")
        .first();

      return user ?? null;
    },
  };
};
