"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { loginSchema, type LoginInput } from "@sparkpilot/shared";
import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { AuthField } from "../../../components/auth/auth-field";
import { PasswordInput } from "../../../components/auth/password-input";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { ApiError } from "../../../lib/api-client";
import { loginAccount, resendVerificationEmail } from "../../../lib/auth-api";
import { getSafeRedirectPath } from "../../../lib/auth-token";
import { applyApiFormErrors, type NormalizedFormError } from "../../../lib/form-errors";
import { queryKeys } from "../../../lib/query-keys";
import { useResendCooldown } from "../../../lib/use-resend-cooldown";

const loginFields = new Set<keyof LoginInput>(["email", "password"]);

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<NormalizedFormError | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<NormalizedFormError | null>(null);
  const { remaining, isCoolingDown, start: startCooldown } = useResendCooldown();

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    const email = new URLSearchParams(window.location.search).get("email");
    if (email) {
      setValue("email", email);
    }
  }, [setValue]);

  const loginMutation = useMutation({
    mutationFn: loginAccount,
    meta: { silent: true },
    onSuccess: (session) => {
      setFormError(null);
      setUnverifiedEmail(null);
      queryClient.setQueryData(queryKeys.auth.profile(), session.user);
      const nextPath =
        typeof window === "undefined"
          ? "/dashboard"
          : getSafeRedirectPath(window.location.search, "/dashboard");
      router.replace(nextPath);
    },
    onError: (error, variables) => {
      const normalized = applyApiFormErrors(error, setError, loginFields);
      setFormError(normalized);
      setResendMessage(null);
      setResendError(null);
      setUnverifiedEmail(normalized.code === "EMAIL_NOT_VERIFIED" ? variables.email : null);
    },
  });

  const resendMutation = useMutation({
    mutationFn: resendVerificationEmail,
    meta: { silent: true },
    onSuccess: (result) => {
      setResendError(null);
      setResendMessage(result.message);
      startCooldown();
    },
    onError: (error) => {
      setResendMessage(null);
      if (error instanceof ApiError && error.status === 429) {
        setResendError({
          code: error.code,
          message: "Too many requests, try again shortly",
        });
        return;
      }
      setResendError({
        message: error instanceof Error ? error.message : "An unexpected error occurred.",
        ...(error instanceof ApiError ? { code: error.code } : {}),
      });
    },
  });

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Enter your credentials to access your workspace.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={handleSubmit((values) => {
            setFormError(null);
            setResendMessage(null);
            setResendError(null);
            loginMutation.mutate(values);
          })}
        >
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription className="space-y-2">
                <p>{formError.message}</p>
                {unverifiedEmail ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={resendMutation.isPending || isCoolingDown}
                    onClick={() => resendMutation.mutate({ email: unverifiedEmail })}
                  >
                    {resendMutation.isPending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Sending...
                      </>
                    ) : isCoolingDown ? (
                      `Resend available in ${remaining}s`
                    ) : (
                      "Resend verification email"
                    )}
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          {resendError ? (
            <Alert variant="destructive">
              <AlertDescription>{resendError.message}</AlertDescription>
            </Alert>
          ) : null}

          {resendMessage ? (
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>{resendMessage}</AlertDescription>
            </Alert>
          ) : null}

          <AuthField id="login-email" label="Email" error={errors.email?.message}>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="ada@company.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              {...register("email")}
            />
          </AuthField>

          <AuthField
            id="login-password"
            label="Password"
            error={errors.password?.message}
            labelAction={
              <Link
                href="/forgot-password"
                className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot password?
              </Link>
            }
          >
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "login-password-error" : undefined}
              {...register("password")}
            />
          </AuthField>

          <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
            {loginMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              "Sign in"
            )}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link
          href="/register"
          className="ml-1 font-medium text-foreground underline underline-offset-4"
        >
          Create account
        </Link>
      </CardFooter>
    </Card>
  );
}
