import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;

export const PlatformRole = {
  USER: "USER",
  PLATFORM_ADMIN: "PLATFORM_ADMIN",
} as const;

export type PlatformRole = (typeof PlatformRole)[keyof typeof PlatformRole];

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    name: z.string().trim().min(1).max(100),
    password: z.string().min(PASSWORD_MIN_LENGTH).max(128),
  })
  .strict();

export type RegisterInput = z.output<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z.string().min(1).max(128),
  })
  .strict();

export type LoginInput = z.output<typeof loginSchema>;

export const resendVerificationSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  })
  .strict();

export type ResendVerificationInput = z.output<typeof resendVerificationSchema>;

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
    password: z.string().min(PASSWORD_MIN_LENGTH).max(128),
  })
  .strict();

export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;

export const authProfileSchema = z.object({
  id: z.string().min(1),
  email: z.email(),
  name: z.string(),
  platformRole: z.enum([PlatformRole.USER, PlatformRole.PLATFORM_ADMIN]),
});

export type AuthProfile = z.output<typeof authProfileSchema>;

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: "At least one profile field must be provided",
  });

export type UpdateProfileInput = z.output<typeof updateProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(6).max(128),
    newPassword: z.string().min(6).max(128),
  })
  .strict()
  .refine((input) => input.currentPassword !== input.newPassword, {
    path: ["newPassword"],
    message: "New password must differ from current password",
  });

export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
