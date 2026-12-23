"use client";

import type {
  AuthProfile,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  ResetPasswordInput,
  UpdateProfileInput,
  VerifyEmailInput,
} from "@sparkpilot/shared";

import { apiFetch, setApiAccessToken } from "./api-client";

export interface RegisteredAccountResult {
  user: AuthProfile;
}

export interface AuthSessionResult {
  user: AuthProfile;
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export interface AuthMessageResult {
  message: string;
}

export function registerAccount(input: RegisterInput): Promise<RegisteredAccountResult> {
  return apiFetch<RegisteredAccountResult>("/auth/register", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
  });
}

export async function loginAccount(input: LoginInput): Promise<AuthSessionResult> {
  const session = await apiFetch<AuthSessionResult>("/auth/login", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
  });
  setApiAccessToken(session.accessToken);
  return session;
}

export function verifyEmailToken(
  input: VerifyEmailInput,
  init?: { signal?: AbortSignal },
): Promise<void> {
  return apiFetch<void>("/auth/verify-email", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
    ...(init?.signal ? { signal: init.signal } : {}),
  });
}

export function resendVerificationEmail(
  input: ResendVerificationInput,
): Promise<AuthMessageResult> {
  return apiFetch<AuthMessageResult>("/auth/resend-verification", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
  });
}

export function requestPasswordReset(input: ForgotPasswordInput): Promise<AuthMessageResult> {
  return apiFetch<AuthMessageResult>("/auth/forgot-password", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
  });
}

export function confirmPasswordReset(input: ResetPasswordInput): Promise<void> {
  return apiFetch<void>("/auth/reset-password", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
  });
}

export function fetchProfile(init?: {
  signal?: AbortSignal;
  optionalSession?: boolean;
}): Promise<AuthProfile> {
  return apiFetch<AuthProfile>("/auth/me", {
    ...(init?.signal ? { signal: init.signal } : {}),
    ...(init?.optionalSession ? { optionalSession: true } : {}),
  });
}

export function updateProfile(input: UpdateProfileInput): Promise<AuthProfile> {
  return apiFetch<AuthProfile>("/auth/me", {
    method: "PATCH",
    body: input,
  });
}

export function changePassword(input: ChangePasswordInput): Promise<void> {
  return apiFetch<void>("/auth/change-password", {
    method: "POST",
    body: input,
  });
}

export function logoutAccount(): Promise<void> {
  return apiFetch<void>("/auth/logout", {
    method: "POST",
    skipAuthRefresh: true,
  });
}

export function logoutAllDevices(): Promise<void> {
  return apiFetch<void>("/auth/logout-all", {
    method: "POST",
  });
}
