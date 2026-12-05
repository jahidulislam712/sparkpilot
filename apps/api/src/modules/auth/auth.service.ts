import { createHash, randomBytes } from "node:crypto";

import { hashPassword, verifyPassword } from "./password.js";
import { AppError } from "../../errors/AppError.js";
import {
  DuplicateEmailError,
  ExpiredEmailVerificationTokenError,
  InvalidEmailVerificationTokenError,
  UsedEmailVerificationTokenError,
  type AuthRepository,
  type RegisteredAccount,
} from "@sparkpilot/db";
import type { LoginInput, RegisterInput, VerifyEmailInput } from "@sparkpilot/shared";
import type { Mailer } from "../../infrastructure/mailer.js";
import { verifyEmailMessage } from "./verify-email.message.js";
import { createAccessToken, type AccessTokenConfig } from "./access-token.js";

interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthService {
  register(input: RegisterInput): Promise<RegisteredAccount>;
  login(input: LoginInput): Promise<{
    user: AuthUser;
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
  }>;
  verifyEmail(input: VerifyEmailInput): Promise<void>;
}

interface AuthServiceDeps {
  authRepository: AuthRepository;
  mailer: Mailer;
  accessToken: AccessTokenConfig;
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

export function createAuthService({
  authRepository,
  mailer,
  accessToken,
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
          ...verifyEmailMessage({ token: verificationToken }),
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
      if (!(await authRepository.recordSuccessfulLogin(user.id))) {
        throw new AppError(403, "LOGIN_NOT_ALLOWED", "Account cannot log in");
      }

      return {
        user: { id: user.id, email: user.email, name: user.name },
        accessToken: token,
        tokenType: "Bearer",
        expiresIn,
      };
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
