import type { PlatformRole } from "@sparkpilot/shared";

import type { DatabaseClient } from "../../prisma/db.js";

export interface RegisterAccountInput {
  email: string;
  name: string;
  passwordHash: string;
  emailVerificationTokenHash: string;
  emailVerificationExpiresAt: Date;
}

export interface RegisteredAccount {
  user: { id: string; email: string; name: string };
}

export interface UserWithPasswordHash {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
  disabledAt: Date | null;
}

export interface AuthSessionRepository {
  findActiveSessionByFamilyId(familyId: string): Promise<{
    userId: string;
    disabledAt: Date | null;
  } | null>;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  name: string;
  platformRole: PlatformRole;
}

export interface UpdatePasswordHashInput {
  userId: string;
  expectedPasswordHash: string;
  passwordHash: string;
}

export interface CreateLoginSessionInput {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface RotateRefreshTokenInput {
  tokenHash: string;
  replacementTokenHash: string;
  replacementExpiresAt: Date;
}

export interface CreatePasswordResetTokenInput {
  email: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface ReplaceEmailVerificationTokenInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  now: Date;
  minIntervalSeconds: number;
}

export interface ConsumePasswordResetTokenInput {
  tokenHash: string;
  passwordHash: string;
}

export type RefreshTokenRotationResult =
  | { status: "rotated"; userId: string; familyId: string }
  | { status: "reused" }
  | { status: "expired" }
  | { status: "invalid" }
  | { status: "account_unavailable" };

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

export class InvalidPasswordResetTokenError extends Error {
  constructor() {
    super("Password reset token is invalid, expired, or already used");
    this.name = "InvalidPasswordResetTokenError";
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
  findUserById(userId: string): Promise<(UserWithPasswordHash & AuthUserProfile) | null>;
  updateUserName(userId: string, name: string): Promise<AuthUserProfile | null>;
  updatePasswordHashIfUnchanged(input: UpdatePasswordHashInput): Promise<boolean>;
  createLoginSession(input: CreateLoginSessionInput): Promise<boolean>;
  rotateRefreshToken(input: RotateRefreshTokenInput): Promise<RefreshTokenRotationResult>;
  revokeRefreshTokenFamily(tokenHash: string): Promise<void>;
  revokeAllRefreshTokens(tokenHash: string): Promise<void>;
  createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<boolean>;
  consumePasswordResetToken(input: ConsumePasswordResetTokenInput): Promise<void>;
  replaceEmailVerificationToken(input: ReplaceEmailVerificationTokenInput): Promise<boolean>;
  consumeEmailVerificationToken(tokenHash: string): Promise<void>;
}

export const createAuthRepository = (
  db: DatabaseClient,
): AuthRepository & AuthSessionRepository => {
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

          await tx.orm.public.EmailToken.create({
            userId: user.id,
            type: "VERIFY_EMAIL",
            tokenHash: input.emailVerificationTokenHash,
            expiresAt: input.emailVerificationExpiresAt,
          });

          return {
            user: { id: user.id, email: user.email, name: user.name },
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

    async findUserById(userId) {
      const user = await db.orm.public.User.whereUnique({ id: userId })
        .select(
          "id",
          "email",
          "name",
          "platformRole",
          "passwordHash",
          "emailVerifiedAt",
          "disabledAt",
        )
        .first();

      return user ?? null;
    },

    async findActiveSessionByFamilyId(familyId) {
      const session = await db.orm.public.RefreshToken.where({
        familyId,
        revokedAt: null,
      })
        .where((token) => token.expiresAt.gt(new Date()))
        .select("userId")
        .include("user", (user) => user.select("disabledAt"))
        .first();

      if (!session || !session.user) {
        return null;
      }

      return {
        userId: session.userId,
        disabledAt: session.user.disabledAt,
      };
    },

    async updateUserName(userId, name) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: userId })
          .select("id", "email", "name", "platformRole")
          .forUpdate()
          .first();

        if (!user) {
          return null;
        }

        await tx.orm.public.User.whereUnique({ id: userId }).update({ name });
        return { ...user, name };
      });
    },

    async updatePasswordHashIfUnchanged(input) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: input.userId })
          .select("passwordHash")
          .forUpdate()
          .first();

        if (!user || user.passwordHash !== input.expectedPasswordHash) {
          return false;
        }

        const now = new Date();
        await tx.orm.public.User.whereUnique({ id: input.userId }).update({
          passwordHash: input.passwordHash,
        });
        await tx.orm.public.RefreshToken.where({
          userId: input.userId,
          revokedAt: null,
        }).updateAll({ revokedAt: now });
        return true;
      });
    },

    async createLoginSession(input) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: input.userId })
          .select("emailVerifiedAt", "disabledAt")
          .forUpdate()
          .first();

        if (!user || !user.emailVerifiedAt || user.disabledAt) {
          return false;
        }

        await tx.orm.public.User.whereUnique({ id: input.userId }).update({
          lastLoginAt: new Date(),
        });
        await tx.orm.public.RefreshToken.create({
          userId: input.userId,
          familyId: input.familyId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        });
        return true;
      });
    },

    async rotateRefreshToken(input) {
      return db.transaction(async (tx) => {
        // Lock the user before token rows, as password changes and session revocations do.
        const owner = await tx.orm.public.RefreshToken.whereUnique({ tokenHash: input.tokenHash })
          .select("userId")
          .first();
        if (!owner) {
          return { status: "invalid" };
        }

        const user = await tx.orm.public.User.whereUnique({ id: owner.userId })
          .select("emailVerifiedAt", "disabledAt")
          .forUpdate()
          .first();
        if (!user) {
          return { status: "invalid" };
        }

        const token = await tx.orm.public.RefreshToken.whereUnique({ tokenHash: input.tokenHash })
          .select("id", "userId", "familyId", "expiresAt", "usedAt", "revokedAt")
          .forUpdate()
          .first();

        if (!token) {
          return { status: "invalid" };
        }

        if (token.usedAt) {
          await tx.orm.public.RefreshToken.where({
            familyId: token.familyId,
            revokedAt: null,
          }).updateAll({ revokedAt: new Date() });
          return { status: "reused" };
        }

        if (token.revokedAt) {
          return { status: "invalid" };
        }

        if (token.expiresAt.getTime() <= Date.now()) {
          return { status: "expired" };
        }

        if (!user.emailVerifiedAt || user.disabledAt) {
          await tx.orm.public.RefreshToken.where({
            familyId: token.familyId,
            revokedAt: null,
          }).updateAll({ revokedAt: new Date() });
          return { status: "account_unavailable" };
        }

        const usedAt = new Date();
        await tx.orm.public.RefreshToken.whereUnique({ id: token.id }).update({ usedAt });
        await tx.orm.public.RefreshToken.create({
          userId: token.userId,
          familyId: token.familyId,
          tokenHash: input.replacementTokenHash,
          expiresAt: input.replacementExpiresAt,
        });

        return { status: "rotated", userId: token.userId, familyId: token.familyId };
      });
    },

    async revokeRefreshTokenFamily(tokenHash) {
      await db.transaction(async (tx) => {
        const owner = await tx.orm.public.RefreshToken.whereUnique({ tokenHash })
          .select("userId")
          .first();
        if (!owner) {
          return;
        }
        const user = await tx.orm.public.User.whereUnique({ id: owner.userId })
          .select("id")
          .forUpdate()
          .first();
        if (!user) {
          return;
        }
        const token = await tx.orm.public.RefreshToken.whereUnique({ tokenHash })
          .select("familyId")
          .forUpdate()
          .first();
        if (!token) {
          return;
        }

        await tx.orm.public.RefreshToken.where({
          familyId: token.familyId,
          revokedAt: null,
        }).updateAll({ revokedAt: new Date() });
      });
    },

    async revokeAllRefreshTokens(tokenHash) {
      await db.transaction(async (tx) => {
        const owner = await tx.orm.public.RefreshToken.whereUnique({ tokenHash })
          .select("userId")
          .first();
        if (!owner) {
          return;
        }
        const user = await tx.orm.public.User.whereUnique({ id: owner.userId })
          .select("id")
          .forUpdate()
          .first();
        if (!user) {
          return;
        }
        const token = await tx.orm.public.RefreshToken.whereUnique({ tokenHash })
          .select("userId")
          .forUpdate()
          .first();
        if (!token) {
          return;
        }

        await tx.orm.public.RefreshToken.where({
          userId: token.userId,
          revokedAt: null,
        }).updateAll({ revokedAt: new Date() });
      });
    },

    async createPasswordResetToken(input) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ email: input.email })
          .select("id")
          .forUpdate()
          .first();
        if (!user) {
          return false;
        }

        await tx.orm.public.EmailToken.where({
          userId: user.id,
          type: "RESET_PASSWORD",
          usedAt: null,
        }).updateAll({ usedAt: new Date() });
        await tx.orm.public.EmailToken.create({
          userId: user.id,
          type: "RESET_PASSWORD",
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        });
        return true;
      });
    },

    async consumePasswordResetToken(input) {
      await db.transaction(async (tx) => {
        const owner = await tx.orm.public.EmailToken.whereUnique({ tokenHash: input.tokenHash })
          .select("userId")
          .first();
        if (!owner) {
          throw new InvalidPasswordResetTokenError();
        }
        const user = await tx.orm.public.User.whereUnique({ id: owner.userId })
          .select("id")
          .forUpdate()
          .first();
        if (!user) {
          throw new InvalidPasswordResetTokenError();
        }
        const token = await tx.orm.public.EmailToken.whereUnique({ tokenHash: input.tokenHash })
          .select("id", "userId", "type", "expiresAt", "usedAt")
          .forUpdate()
          .first();

        if (
          !token ||
          token.type !== "RESET_PASSWORD" ||
          token.usedAt ||
          token.expiresAt.getTime() <= Date.now()
        ) {
          throw new InvalidPasswordResetTokenError();
        }

        const now = new Date();
        await tx.orm.public.EmailToken.whereUnique({ id: token.id }).update({ usedAt: now });
        await tx.orm.public.User.whereUnique({ id: token.userId }).update({
          passwordHash: input.passwordHash,
        });
        await tx.orm.public.RefreshToken.where({
          userId: token.userId,
          revokedAt: null,
        }).updateAll({ revokedAt: now });
      });
    },

    async replaceEmailVerificationToken(input) {
      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User.whereUnique({ id: input.userId })
          .select(
            "id",
            "emailVerifiedAt",
            "disabledAt",
            "verificationEmailSentCount",
            "verificationEmailWindowStartedAt",
            "verificationEmailLastSentAt",
          )
          .forUpdate()
          .first();
        if (!user || user.emailVerifiedAt || user.disabledAt) {
          return false;
        }

        if (
          user.verificationEmailLastSentAt &&
          user.verificationEmailLastSentAt.getTime() + input.minIntervalSeconds * 1000 >
            input.now.getTime()
        ) {
          return false;
        }

        const windowStartedAt =
          user.verificationEmailWindowStartedAt &&
          user.verificationEmailWindowStartedAt.getTime() + 24 * 60 * 60 * 1000 >
            input.now.getTime()
            ? user.verificationEmailWindowStartedAt
            : input.now;
        const sentCount = windowStartedAt === input.now ? 0 : user.verificationEmailSentCount;
        if (sentCount >= 5) {
          return false;
        }

        await tx.orm.public.EmailToken.where({
          userId: input.userId,
          type: "VERIFY_EMAIL",
        }).deleteAll();
        await tx.orm.public.EmailToken.create({
          userId: input.userId,
          type: "VERIFY_EMAIL",
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        });
        await tx.orm.public.User.whereUnique({ id: input.userId }).update({
          verificationEmailSentCount: sentCount + 1,
          verificationEmailWindowStartedAt: windowStartedAt,
          verificationEmailLastSentAt: input.now,
        });
        return true;
      });
    },

    async consumeEmailVerificationToken(tokenHash) {
      await db.transaction(async (tx) => {
        const owner = await tx.orm.public.EmailToken.whereUnique({ tokenHash })
          .select("userId")
          .first();
        if (!owner) {
          throw new InvalidEmailVerificationTokenError();
        }
        const user = await tx.orm.public.User.whereUnique({ id: owner.userId })
          .select("id")
          .forUpdate()
          .first();
        if (!user) {
          throw new InvalidEmailVerificationTokenError();
        }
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
