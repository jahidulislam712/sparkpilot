"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { resendVerificationSchema, type ResendVerificationInput } from "@sparkpilot/shared";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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
import { ApiError } from "../../../lib/api-client";
import { resendVerificationEmail, verifyEmailToken } from "../../../lib/auth-api";
import { extractTokenFromLocation } from "../../../lib/auth-token";
import { applyApiFormErrors, type NormalizedFormError } from "../../../lib/form-errors";
import { useResendCooldown } from "../../../lib/use-resend-cooldown";
import {
  getVerifyEmailFailureKind,
  getVerifyEmailFailureText,
  type VerifyEmailFailureKind,
} from "../../../lib/verify-email-errors";

type VerificationStatus = "checking" | "verifying" | "verified" | "error" | "idle";

const resendFields = new Set<keyof ResendVerificationInput>(["email"]);

export default function VerifyEmailPage() {
  const startedRef = useRef(false);
  const [status, setStatus] = useState<VerificationStatus>("checking");
  const [failureKind, setFailureKind] = useState<VerifyEmailFailureKind | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<NormalizedFormError | null>(null);
  const { remaining, isCoolingDown, start: startCooldown } = useResendCooldown();

  const resendForm = useForm<ResendVerificationInput>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: { email: "" },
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
      setResendError(applyApiFormErrors(error, resendForm.setError, resendFields));
    },
  });

  useEffect(() => {
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;

    const token = extractTokenFromLocation(window.location.hash);
    window.history.replaceState(null, "", window.location.pathname);

    if (!token) {
      setStatus("idle");
      return;
    }

    setStatus("verifying");
    verifyEmailToken({ token })
      .then(() => {
        setFailureKind(null);
        setStatus("verified");
      })
      .catch((error: unknown) => {
        setFailureKind(getVerifyEmailFailureKind(error));
        setStatus("error");
      });
  }, []);

  if (status === "checking" || status === "verifying") {
    return (
      <Card role="status">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <CardTitle>Verifying your email</CardTitle>
          <CardDescription>
            Confirming your verification link. Please wait a moment.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (status === "verified") {
    return (
      <Card role="status">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <CardTitle>Email verified</CardTitle>
          <CardDescription>
            Your email address is confirmed. You can now sign in to your SparkPilot account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href="/login">Sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          {status === "error" ? (
            <AlertCircle className="h-5 w-5 text-destructive" />
          ) : (
            <Mail className="h-5 w-5" />
          )}
        </div>
        <CardTitle>{status === "error" ? "Verification failed" : "Verify your email"}</CardTitle>
        <CardDescription>
          {status === "error" && failureKind
            ? getVerifyEmailFailureText(failureKind)
            : "Request a fresh verification link for your account email."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form
          className="grid gap-4"
          noValidate
          onSubmit={resendForm.handleSubmit((values) => {
            setResendError(null);
            setResendMessage(null);
            resendMutation.mutate(values);
          })}
        >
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

          <AuthField
            id="verify-resend-email"
            label="Resend verification email"
            error={resendForm.formState.errors.email?.message}
          >
            <Input
              id="verify-resend-email"
              type="email"
              autoComplete="email"
              placeholder="ada@company.com"
              aria-invalid={Boolean(resendForm.formState.errors.email)}
              aria-describedby={
                resendForm.formState.errors.email ? "verify-resend-email-error" : undefined
              }
              {...resendForm.register("email")}
            />
          </AuthField>

          <Button
            type="submit"
            className="w-full"
            disabled={resendMutation.isPending || isCoolingDown}
          >
            {resendMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending email...
              </>
            ) : isCoolingDown ? (
              `Resend available in ${remaining}s`
            ) : (
              "Send verification email"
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
