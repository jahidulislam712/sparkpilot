import { createHash, randomBytes, randomUUID } from "node:crypto";

import { hashPassword, verifyPassword } from "./password.js";
import { AppError } from "../../errors/AppError.js";
import {
  DuplicateEmailError,
  ExpiredEmailVerificationTokenError,
  InvalidPasswordResetTokenError,
  InvalidEmailVerificationTokenError,
  UsedEmailVerificationTokenError,
  type AuthRepository,
  type RegisteredAccount,
  type UserWithPasswordHash,
} from "@sparkpilot/db";
import type {
  AuthProfile,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  UpdateProfileInput,
  VerifyEmailInput,
} from "@sparkpilot/shared";
import type { Mailer } from "../../infrastructure/mailer.js";
import { verifyEmailMessage } from "./verify-email.message.js";
import { passwordResetMessage } from "./password-reset.message.js";
import { createAccessToken, type AccessTokenConfig } from "./access-token.js";

interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthService {
  register(input: RegisterInput): Promise<RegisteredAccount>;
  login(input: LoginInput): Promise<AuthLoginResult>;
  refresh(token: string): Promise<AuthRefreshResult>;
  getProfile(userId: string): Promise<AuthProfile>;
  updateProfile(userId: string, input: UpdateProfileInput): Promise<AuthProfile>;
  changePassword(userId: string, input: ChangePasswordInput): Promise<void>;
  logout(token: string): Promise<void>;
  logoutAll(token: string): Promise<void>;
  forgotPassword(input: ForgotPasswordInput): Promise<void>;
  resetPassword(input: ResetPasswordInput): Promise<void>;
  verifyEmail(input: VerifyEmailInput): Promise<void>;
}

interface AuthLoginResult {
  user: AuthUser;
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  refreshToken: string;
  refreshTokenMaxAge: number;
}

interface AuthRefreshResult {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  refreshToken: string;
  refreshTokenMaxAge: number;
}

interface RefreshTokenCredentials {
  token: string;
  tokenHash: string;
  expiresAt: Date;
  maxAge: number;
}

interface AuthServiceDeps {
  authRepository: AuthRepository;
  mailer: Mailer;
  accessToken: AccessTokenConfig;
  refreshTokenDays: number;
  webAppUrl: string;
}

// Organization slug
function organizationSlug(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  return `${base || "organization"}-${randomBytes(6).toString("hex")}`;
}

function hashEmailVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashPasswordResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function requireActiveUser(user: UserWithPasswordHash | null): UserWithPasswordHash {
  if (!user) {
    throw new AppError(
      401,
      "INVALID_ACCESS_TOKEN",
      "Account associated with access token is unavailable",
    );
  }
  if (user.disabledAt) {
    throw new AppError(403, "ACCOUNT_DISABLED", "Account is disabled");
  }
  if (!user.emailVerifiedAt) {
    throw new AppError(403, "EMAIL_NOT_VERIFIED", "Verify your email address before continuing");
  }
  return user;
}

function authProfile(user: { id: string; email: string; name: string }): AuthProfile {
  return { id: user.id, email: user.email, name: user.name };
}

function createRefreshTokenCredentials(refreshTokenDays: number): RefreshTokenCredentials {
  const token = randomBytes(32).toString("base64url");
  const maxAge = refreshTokenDays * 24 * 60 * 60 * 1000;

  return {
    token,
    tokenHash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + maxAge),
    maxAge,
  };
}

export function createAuthService({
  authRepository,
  mailer,
  accessToken,
  refreshTokenDays,
  webAppUrl,
}: AuthServiceDeps): AuthService {
  return {
    async register(input) {
      const verificationToken = randomBytes(32).toString("base64url");
      const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      try {
        const account = await authRepository.register({
          email: input.email,
          name: input.name,
          passwordHash: await hashPassword(input.password),
          organizationName: input.organizationName,
          organizationSlug: organizationSlug(input.organizationName),
          emailVerificationTokenHash: hashEmailVerificationToken(verificationToken),
          emailVerificationExpiresAt: verificationExpiresAt,
        });

        await mailer.send({
          to: input.email,
          ...verifyEmailMessage({ token: verificationToken, webAppUrl }),
        });
        return account;
      } catch (error) {
        if (error instanceof DuplicateEmailError) {
          throw new AppError(
            409,
            "EMAIL_ALREADY_REGISTERED",
            "Email address is already registered",
          );
        }
        throw error;
      }
    },

    async login(input) {
      const user = await authRepository.findUserByEmail(input.email);
      const passwordValid = user ? await verifyPassword(input.password, user.passwordHash) : false;

      if (!user || !passwordValid) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
      }

      if (user.disabledAt) {
        throw new AppError(403, "ACCOUNT_DISABLED", "Account is disabled");
      }

      if (!user.emailVerifiedAt) {
        throw new AppError(
          403,
          "EMAIL_NOT_VERIFIED",
          "Verify your email address before logging in. Check your email for verification instructions.",
        );
      }

      const { token, expiresIn } = await createAccessToken(user.id, accessToken);
      const refreshToken = createRefreshTokenCredentials(refreshTokenDays);
      if (
        !(await authRepository.createLoginSession({
          userId: user.id,
          familyId: randomUUID(),
          tokenHash: refreshToken.tokenHash,
          expiresAt: refreshToken.expiresAt,
        }))
      ) {
        throw new AppError(403, "LOGIN_NOT_ALLOWED", "Account cannot log in");
      }

      return {
        user: { id: user.id, email: user.email, name: user.name },
        accessToken: token,
        tokenType: "Bearer",
        expiresIn,
        refreshToken: refreshToken.token,
        refreshTokenMaxAge: refreshToken.maxAge,
      };
    },

    async refresh(presentedToken) {
      const replacementToken = createRefreshTokenCredentials(refreshTokenDays);
      const rotation = await authRepository.rotateRefreshToken({
        tokenHash: hashRefreshToken(presentedToken),
        replacementTokenHash: replacementToken.tokenHash,
        replacementExpiresAt: replacementToken.expiresAt,
      });

      if (rotation.status === "reused") {
        throw new AppError(
          401,
          "REFRESH_TOKEN_REUSED",
          "Refresh token reuse detected; sign in again",
        );
      }

      if (rotation.status === "account_unavailable") {
        throw new AppError(403, "ACCOUNT_NOT_AVAILABLE", "Account cannot refresh tokens");
      }

      if (rotation.status !== "rotated") {
        throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
      }

      const { token, expiresIn } = await createAccessToken(rotation.userId, accessToken);
      return {
        accessToken: token,
        tokenType: "Bearer",
        expiresIn,
        refreshToken: replacementToken.token,
        refreshTokenMaxAge: replacementToken.maxAge,
      };
    },

    async getProfile(userId) {
      const user = requireActiveUser(await authRepository.findUserById(userId));
      return authProfile(user);
    },

    async updateProfile(userId, input) {
      requireActiveUser(await authRepository.findUserById(userId));
      if (input.name === undefined) {
        throw new AppError(400, "INVALID_PROFILE_UPDATE", "At least one profile field is required");
      }

      const user = await authRepository.updateUserName(userId, input.name);
      if (!user) {
        throw new AppError(
          401,
          "INVALID_ACCESS_TOKEN",
          "Account associated with access token is unavailable",
        );
      }
      return authProfile(user);
    },

    async changePassword(userId, input) {
      const user = requireActiveUser(await authRepository.findUserById(userId));
      if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
        throw new AppError(400, "INVALID_CURRENT_PASSWORD", "Current password is incorrect");
      }

      const updated = await authRepository.updatePasswordHashIfUnchanged({
        userId,
        expectedPasswordHash: user.passwordHash,
        passwordHash: await hashPassword(input.newPassword),
      });
      if (!updated) {
        throw new AppError(400, "INVALID_CURRENT_PASSWORD", "Current password is incorrect");
      }
    },

    async logout(token) {
      await authRepository.revokeRefreshTokenFamily(hashRefreshToken(token));
    },

    async logoutAll(token) {
      await authRepository.revokeAllRefreshTokens(hashRefreshToken(token));
    },

    async forgotPassword(input) {
      const token = randomBytes(32).toString("base64url");
      const tokenCreated = await authRepository.createPasswordResetToken({
        email: input.email,
        tokenHash: hashPasswordResetToken(token),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      if (!tokenCreated) {
        return;
      }

      await mailer.send({
        to: input.email,
        ...passwordResetMessage({ token, webAppUrl }),
      });
    },

    async resetPassword(input) {
      try {
        await authRepository.consumePasswordResetToken({
          tokenHash: hashPasswordResetToken(input.token),
          passwordHash: await hashPassword(input.password),
        });
      } catch (error) {
        if (error instanceof InvalidPasswordResetTokenError) {
          throw new AppError(
            400,
            "INVALID_PASSWORD_RESET_TOKEN",
            "Password reset token is invalid, expired, or already used",
          );
        }
        throw error;
      }
    },

    async verifyEmail(input) {
      try {
        await authRepository.consumeEmailVerificationToken(hashEmailVerificationToken(input.token));
      } catch (error) {
        if (
          error instanceof InvalidEmailVerificationTokenError ||
          error instanceof ExpiredEmailVerificationTokenError ||
          error instanceof UsedEmailVerificationTokenError
        ) {
          throw new AppError(
            400,
            "INVALID_EMAIL_VERIFICATION_TOKEN",
            "Email verification token is invalid, expired, or already used",
          );
        }
        throw error;
      }
    },
  };
}
