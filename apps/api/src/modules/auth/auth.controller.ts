import type { RequestHandler } from "express";

import type { LoginInput, RegisterInput, VerifyEmailInput } from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import { getValidatedBody } from "../../middleware/validate.js";
import type { AuthService } from "./auth.service.js";

export const REFRESH_TOKEN_COOKIE_NAME = "sparkpilot_refresh";
export const REFRESH_TOKEN_COOKIE_PATH = "/api/v1/auth/refresh";

const refreshCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: REFRESH_TOKEN_COOKIE_PATH,
};

export interface AuthController {
  register: RequestHandler;
  login: RequestHandler;
  refresh: RequestHandler;
  verifyEmail: RequestHandler;
}

export function createAuthController(authService: AuthService): AuthController {
  const register: RequestHandler = async (request, response) => {
    const input = getValidatedBody<RegisterInput>(request);
    const account = await authService.register(input);
    response.status(201).json(account);
  };

  const login: RequestHandler = async (request, response) => {
    const input = getValidatedBody<LoginInput>(request);
    const { refreshToken, refreshTokenMaxAge, ...result } = await authService.login(input);
    response.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      ...refreshCookieOptions,
      maxAge: refreshTokenMaxAge,
    });
    response.status(200).json(result);
  };

  const refresh: RequestHandler = async (request, response) => {
    const token = request.cookies?.[REFRESH_TOKEN_COOKIE_NAME];
    if (typeof token !== "string" || token.length === 0) {
      throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh token is required");
    }

    const { refreshToken, refreshTokenMaxAge, ...result } = await authService.refresh(token);
    response.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      ...refreshCookieOptions,
      maxAge: refreshTokenMaxAge,
    });
    response.status(200).json(result);
  };

  const verifyEmail: RequestHandler = async (request, response) => {
    const input = getValidatedBody<VerifyEmailInput>(request);
    await authService.verifyEmail(input);
    response.status(204).send();
  };

  return {
    register,
    login,
    refresh,
    verifyEmail,
  };
}
