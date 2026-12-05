import { randomBytes } from "node:crypto";

import { hashPassword, verifyPassword } from "./password.js";
import { AppError } from "../../errors/AppError.js";
import { DuplicateEmailError, type AuthRepository, type RegisteredAccount } from "@sparkpilot/db";
import type { LoginInput, RegisterInput } from "@sparkpilot/shared";

interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthService {
  register(input: RegisterInput): Promise<RegisteredAccount>;
  login(input: LoginInput): Promise<{ user: AuthUser }>;
}

interface AuthServiceDeps {
  authRepository: AuthRepository;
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

export function createAuthService({ authRepository }: AuthServiceDeps): AuthService {
  return {
    async register(input) {
      try {
        return await authRepository.register({
          email: input.email,
          name: input.name,
          passwordHash: await hashPassword(input.password),
          organizationName: input.organizationName,
          organizationSlug: organizationSlug(input.organizationName),
        });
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

      return { user: { id: user.id, email: user.email, name: user.name } };
    },
  };
}
