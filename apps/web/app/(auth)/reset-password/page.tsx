"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { PASSWORD_MIN_LENGTH } from "@sparkpilot/shared";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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
import { confirmPasswordReset } from "../../../lib/auth-api";
import { resetPasswordFormSchema, type ResetPasswordFormInput } from "../../../lib/auth-schemas";
import { extractTokenFromLocation } from "../../../lib/auth-token";
import { applyApiFormErrors, type NormalizedFormError } from "../../../lib/form-errors";

type ResetStatus = "checking" | "ready" | "missing" | "success";

const resetFields = new Set<keyof ResetPasswordFormInput>(["password", "confirmPassword"]);

export default function ResetPasswordPage() {
  const tokenRef = useRef<string | null | undefined>(undefined);
  const [status, setStatus] = useState<ResetStatus>("checking");
  const [formError, setFormError] = useState<NormalizedFormError | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ResetPasswordFormInput>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    if (tokenRef.current === undefined) {
      tokenRef.current = extractTokenFromLocation(window.location.hash);
      if (window.location.hash) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      }
    }

    if (!tokenRef.current) {
      setStatus("missing");
      return;
    }

    setStatus("ready");
  }, []);

  const resetMutation = useMutation({
    mutationFn: confirmPasswordReset,
    meta: { silent: true },
    onSuccess: () => {
      setFormError(null);
      setStatus("success");
    },
    onError: (error) => {
      setFormError(applyApiFormErrors(error, setError, resetFields));
    },
  });

  if (status === "checking") {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <CardTitle>Loading reset link</CardTitle>
          <CardDescription>Validating your password reset link.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (status === "missing") {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertCircle className="h-5 w-5" />
          </div>
          <CardTitle>Invalid reset link</CardTitle>
          <CardDescription>
            This password reset link is missing a token or is incomplete.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button asChild className="w-full">
            <Link href="/forgot-password">Request a new reset link</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">Back to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (status === "success") {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <CardTitle>Password updated</CardTitle>
          <CardDescription>
            Your password has been reset. All previous sessions were signed out for your security.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href="/login">Sign in with new password</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle>Choose a new password</CardTitle>
        <CardDescription>Enter a new password for your SparkPilot account.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={handleSubmit((values) => {
            const token = tokenRef.current;
            if (!token) {
              setStatus("missing");
              return;
            }
            setFormError(null);
            resetMutation.mutate({ token, password: values.password });
          })}
        >
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription className="space-y-1">
                <p>{formError.message}</p>
                {formError.code === "INVALID_PASSWORD_RESET_TOKEN" ? (
                  <p>
                    <Link
                      href="/forgot-password"
                      className="font-medium underline underline-offset-4"
                    >
                      Request a new reset link
                    </Link>
                    .
                  </p>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          <AuthField
            id="reset-password"
            label="New password"
            error={errors.password?.message}
            hint={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
          >
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              placeholder="Enter new password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "reset-password-error" : "reset-password-hint"}
              {...register("password")}
            />
          </AuthField>

          <AuthField
            id="reset-confirm-password"
            label="Confirm new password"
            error={errors.confirmPassword?.message}
          >
            <PasswordInput
              id="reset-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter new password"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? "reset-confirm-password-error" : undefined}
              {...register("confirmPassword")}
            />
          </AuthField>

          <Button type="submit" className="w-full" disabled={resetMutation.isPending}>
            {resetMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Updating password...
              </>
            ) : (
              "Update password"
            )}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center">
        <Button asChild variant="link">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
