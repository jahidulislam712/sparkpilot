import { z } from "zod";

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    name: z.string().trim().min(1).max(100),
    password: z.string().min(6).max(128),
    organizationName: z.string().trim().min(1).max(120),
  })
  .strict();

export type RegisterInput = z.output<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z.string().min(6).max(128),
  })
  .strict();

export type LoginInput = z.output<typeof loginSchema>;

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(1).max(256),
  })
  .strict();

export type VerifyEmailInput = z.output<typeof verifyEmailSchema>;

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  })
  .strict();

export type ForgotPasswordInput = z.output<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1).max(256),
    password: z.string().min(6).max(128),
  })
  .strict();

export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;
