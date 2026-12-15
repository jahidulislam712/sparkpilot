import { zodResolver } from "@hookform/resolvers/zod";
import {
  PASSWORD_MIN_LENGTH,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
} from "@sparkpilot/shared";
import { describe, expect, it } from "vitest";

import { resetPasswordFormSchema } from "../lib/auth-schemas";

describe("auth form schemas", () => {
  it("requires PASSWORD_MIN_LENGTH for register and reset passwords", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(12);

    expect(
      registerSchema.safeParse({
        name: "Ada",
        email: "ada@example.com",
        password: "12345678901",
      }).success,
    ).toBe(false);

    expect(
      resetPasswordFormSchema.safeParse({
        password: "12345678901",
        confirmPassword: "12345678901",
      }).success,
    ).toBe(false);

    expect(
      resetPasswordFormSchema.safeParse({
        password: "new secure password",
        confirmPassword: "new secure password",
      }).success,
    ).toBe(true);
  });

  it("validates matching passwords in resetPasswordFormSchema", () => {
    const mismatch = resetPasswordFormSchema.safeParse({
      password: "new secure password",
      confirmPassword: "different password",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }
  });

  it("keeps loginSchema at min(1) and integrates with zodResolver", async () => {
    const resolver = zodResolver(registerSchema);
    const invalidResult = await resolver(
      { name: "", email: "not-an-email", password: "123" },
      undefined,
      { fields: {}, shouldUseNativeValidation: false },
    );

    expect(Object.keys(invalidResult.errors)).toEqual(
      expect.arrayContaining(["name", "email", "password"]),
    );

    const validLogin = await zodResolver(loginSchema)(
      { email: " ADA@EXAMPLE.COM ", password: "x" },
      undefined,
      { fields: {}, shouldUseNativeValidation: false },
    );
    expect(validLogin.errors).toEqual({});
    expect(validLogin.values).toEqual({
      email: "ada@example.com",
      password: "x",
    });

    const validForgot = await zodResolver(forgotPasswordSchema)(
      { email: " ADA@EXAMPLE.COM " },
      undefined,
      { fields: {}, shouldUseNativeValidation: false },
    );
    expect(validForgot.values).toEqual({ email: "ada@example.com" });
  });
});
