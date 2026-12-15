"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  PASSWORD_MIN_LENGTH,
  registerSchema,
  type RegisterInput,
  type ResendVerificationInput,
} from "@sparkpilot/shared";
import { CheckCircle2, Loader2, MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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
import { registerAccount, resendVerificationEmail } from "../../../lib/auth-api";
import { applyApiFormErrors, type NormalizedFormError } from "../../../lib/form-errors";
import { useResendCooldown } from "../../../lib/use-resend-cooldown";

const registerFields = new Set<keyof RegisterInput>(["name", "email", "password"]);
const resendFields = new Set<keyof ResendVerificationInput>(["email"]);

export default function RegisterPage() {
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [formError, setFormError] = useState<NormalizedFormError | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<NormalizedFormError | null>(null);
  const { remaining, isCoolingDown, start: startCooldown } = useResendCooldown();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
  });

  const registerMutation = useMutation({
    mutationFn: registerAccount,
    meta: { silent: true },
    onSuccess: (result) => {
      setFormError(null);
      setResendMessage(null);
      setResendError(null);
      setRegisteredEmail(result.user.email);
    },
    onError: (error) => {
      setFormError(applyApiFormErrors(error, setError, registerFields));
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
      setResendError(applyApiFormErrors(error, setError, resendFields));
    },
  });

  if (registeredEmail) {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MailCheck className="h-5 w-5" />
          </div>
          <CardTitle>Check your email</CardTitle>
          <CardDescription>
            We sent a verification link to{" "}
            <span className="font-medium text-foreground">{registeredEmail}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-center text-sm text-muted-foreground">
            Open the link in that email to activate your account before signing in.
          </p>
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
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={resendMutation.isPending || isCoolingDown}
            onClick={() => resendMutation.mutate({ email: registeredEmail })}
          >
            {resendMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending...
              </>
            ) : isCoolingDown ? (
              `Resend available in ${remaining}s`
            ) : (
              "Resend verification email"
            )}
          </Button>
        </CardContent>
        <CardFooter className="justify-center">
          <Button asChild variant="link">
            <Link href="/login">Back to sign in</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle>Create account</CardTitle>
        <CardDescription>Start building AI support for your workspace.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={handleSubmit((values) => {
            setFormError(null);
            registerMutation.mutate(values);
          })}
        >
          {formError ? (
            <Alert variant="destructive">
              <AlertDescription className="space-y-1">
                <p>{formError.message}</p>
                {formError.code === "EMAIL_ALREADY_REGISTERED" ? (
                  <p>
                    Already registered?{" "}
                    <Link href="/login" className="font-medium underline underline-offset-4">
                      Sign in instead
                    </Link>
                  </p>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          <AuthField id="register-name" label="Full name" error={errors.name?.message}>
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="Ada Lovelace"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "register-name-error" : undefined}
              {...register("name")}
            />
          </AuthField>

          <AuthField id="register-email" label="Work email" error={errors.email?.message}>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="ada@company.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "register-email-error" : undefined}
              {...register("email")}
            />
          </AuthField>

          <AuthField
            id="register-password"
            label="Password"
            error={errors.password?.message}
            hint={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
          >
            <PasswordInput
              id="register-password"
              autoComplete="new-password"
              placeholder="Create a password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "register-password-error" : "register-password-hint"
              }
              {...register("password")}
            />
          </AuthField>

          <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
            {registerMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              "Create account"
            )}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center text-sm text-muted-foreground">
        Already have an account?{" "}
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
