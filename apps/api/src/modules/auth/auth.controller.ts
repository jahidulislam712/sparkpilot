import type { Request, RequestHandler } from "express";

import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  ResendVerificationInput,
  UpdateProfileInput,
  VerifyEmailInput,
} from "@sparkpilot/shared";

import { AppError } from "../../errors/AppError.js";
import { getValidatedBody } from "../../middleware/validate.js";
import type { AuthService } from "./auth.service.js";
import { env } from "@sparkpilot/config/env";

export const refreshCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: env.REFRESH_TOKEN_COOKIE_PATH,
};

export interface AuthController {
  register: RequestHandler;
  login: RequestHandler;
  getProfile: RequestHandler;
  updateProfile: RequestHandler;
  changePassword: RequestHandler;
  refresh: RequestHandler;
  logout: RequestHandler;
  logoutAll: RequestHandler;
  forgotPassword: RequestHandler;
  resetPassword: RequestHandler;
  verifyEmail: RequestHandler;
  resendVerification: RequestHandler;
}

export function createAuthController(authService: AuthService): AuthController {
  const getAuthUserId = (request: Request): string => {
    if (!request.auth) {
      throw new AppError(401, "ACCESS_TOKEN_REQUIRED", "Bearer access token is required");
    }
    return request.auth.userId;
  };

  const register: RequestHandler = async (request, response) => {
    const input = getValidatedBody<RegisterInput>(request);
    const account = await authService.register(input);
    response.status(201).json(account);
  };

  const login: RequestHandler = async (request, response) => {
    const input = getValidatedBody<LoginInput>(request);
    const { refreshToken, refreshTokenMaxAge, ...result } = await authService.login(input);
    response.cookie(env.REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      ...refreshCookieOptions,
      maxAge: refreshTokenMaxAge,
    });
    response.status(200).json(result);
  };

  const getProfile: RequestHandler = async (request, response) => {
    const profile = await authService.getProfile(getAuthUserId(request));
    response.status(200).json(profile);
  };

  const updateProfile: RequestHandler = async (request, response) => {
    const input = getValidatedBody<UpdateProfileInput>(request);
    const profile = await authService.updateProfile(getAuthUserId(request), input);
    response.status(200).json(profile);
  };

  const changePassword: RequestHandler = async (request, response) => {
    const input = getValidatedBody<ChangePasswordInput>(request);
    await authService.changePassword(getAuthUserId(request), input);
    response.status(204).send();
  };

  const refresh: RequestHandler = async (request, response) => {
    const token = request.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];
    if (typeof token !== "string" || token.length === 0) {
      throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh token is required");
    }

    const { refreshToken, refreshTokenMaxAge, ...result } = await authService.refresh(token);
    response.cookie(env.REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      ...refreshCookieOptions,
      maxAge: refreshTokenMaxAge,
    });
    response.status(200).json(result);
  };

  const logout: RequestHandler = async (request, response) => {
    const token = request.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];
    if (typeof token === "string" && token.length > 0) {
      await authService.logout(token);
    }

    response.clearCookie(env.REFRESH_TOKEN_COOKIE_NAME, refreshCookieOptions);
    response.status(204).send();
  };

  const logoutAll: RequestHandler = async (request, response) => {
    const token = request.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];
    if (typeof token === "string" && token.length > 0) {
      await authService.logoutAll(token);
    }

    response.clearCookie(env.REFRESH_TOKEN_COOKIE_NAME, refreshCookieOptions);
    response.status(204).send();
  };

  const forgotPassword: RequestHandler = async (request, response) => {
    const input = getValidatedBody<ForgotPasswordInput>(request);
    await authService.forgotPassword(input);
    response.status(200).json({
      message: "If an account exists for this email, password reset instructions will be sent.",
    });
  };

  const resetPassword: RequestHandler = async (request, response) => {
    const input = getValidatedBody<ResetPasswordInput>(request);
    await authService.resetPassword(input);
    response.status(204).send();
  };

  const verifyEmail: RequestHandler = async (request, response) => {
    const input = getValidatedBody<VerifyEmailInput>(request);
    await authService.verifyEmail(input);
    response.status(204).send();
  };

  const resendVerification: RequestHandler = async (request, response) => {
    const input = getValidatedBody<ResendVerificationInput>(request);
    const result = await authService.resendVerification(input);
    response.status(202).json(result);
  };

  return {
    register,
    login,
    getProfile,
    updateProfile,
    changePassword,
    refresh,
    logout,
    logoutAll,
    forgotPassword,
    resetPassword,
    verifyEmail,
    resendVerification,
  };
}
