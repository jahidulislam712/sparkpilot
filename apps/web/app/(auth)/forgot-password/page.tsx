"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@sparkpilot/shared";
import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { AuthField } from "../../../components/auth/auth-field";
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
import { requestPasswordReset } from "../../../lib/auth-api";
import { applyApiFormErrors, type NormalizedFormError } from "../../../lib/form-errors";

const forgotFields = new Set<keyof ForgotPasswordInput>(["email"]);

export default function ForgotPasswordPage() {
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<NormalizedFormError | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const forgotMutation = useMutation({
    mutationFn: requestPasswordReset,
    meta: { silent: true },
    onSuccess: (result) => {
      setFormError(null);
      setConfirmationMessage(result.message);
    },
    onError: (error) => {
      setFormError(applyApiFormErrors(error, setError, forgotFields));
    },
  });

  if (confirmationMessage) {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <CardTitle>Check your inbox</CardTitle>
          <CardDescription>{confirmationMessage}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button asChild className="w-full">
            <Link href="/login">Back to sign in</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => setConfirmationMessage(null)}
          >
            Try a different email
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle>Reset your password</CardTitle>
        <CardDescription>
          Enter your account email and we&apos;ll send you a link to choose a new password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={handleSubmit((values) => {
            setFormError(null);
            forgotMutation.mutate(values);
          })}
        >
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription>{formError.message}</AlertDescription>
            </Alert>
          ) : null}

          <AuthField id="forgot-email" label="Email" error={errors.email?.message}>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="ada@company.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "forgot-email-error" : undefined}
              {...register("email")}
            />
          </AuthField>

          <Button type="submit" className="w-full" disabled={forgotMutation.isPending}>
            {forgotMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending instructions...
              </>
            ) : (
              "Send reset link"
            )}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center text-sm text-muted-foreground">
        Remember your password?{" "}
        <Link
          href="/login"
          className="ml-1 font-medium text-foreground underline underline-offset-4"
        >
          Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
