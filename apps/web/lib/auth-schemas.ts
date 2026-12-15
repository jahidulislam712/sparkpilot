import { z } from "zod";
import { resetPasswordSchema } from "@sparkpilot/shared";

export const resetPasswordFormSchema = z
  .object({
    password: resetPasswordSchema.shape.password,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((input) => input.password === input.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export type ResetPasswordFormInput = z.output<typeof resetPasswordFormSchema>;
