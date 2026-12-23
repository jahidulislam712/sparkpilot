"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PASSWORD_MIN_LENGTH, acceptInvitationWithSignupSchema } from "@sparkpilot/shared";
import { AlertCircle, Loader2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import { AuthField } from "../../../../components/auth/auth-field";
import { PasswordInput } from "../../../../components/auth/password-input";
import { Alert, AlertDescription } from "../../../../components/ui/alert";
import { Button } from "../../../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { ApiError } from "../../../../lib/api-client";
import {
  acceptOrganizationInvitation,
  acceptOrganizationInvitationWithSignup,
  previewOrganizationInvitation,
} from "../../../../lib/invitation-api";
import { setLastUsedOrgId } from "../../../../lib/last-used-org";
import { orgPath } from "../../../../lib/org-paths";
import { queryKeys } from "../../../../lib/query-keys";
import { useSession } from "../../../../lib/use-session";

const INVITATION_TOKEN_KEY = "sparkpilot.invitation-token";

type InvitationStatus = "checking" | "invalid" | "ready";

export default function AcceptInvitationPage() {
  const startedRef = useRef(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSession({ optional: true });
  const [status, setStatus] = useState<InvitationStatus>("checking");
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<{
    organizationName: string;
    email: string;
    accountExists: boolean;
    role: string;
  } | null>(null);
  const [previewError, setPreviewError] = useState<ApiError | null>(null);

  const signupForm = useForm({
    resolver: zodResolver(acceptInvitationWithSignupSchema),
    defaultValues: { token: "", name: "", password: "" },
  });

  useEffect(() => {
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;

    const hashParams = new URLSearchParams(
      window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash,
    );
    const invitationToken =
      hashParams.get("token")?.trim() || sessionStorage.getItem(INVITATION_TOKEN_KEY)?.trim() || "";
    window.history.replaceState(null, "", window.location.pathname);

    if (!invitationToken) {
      setStatus("invalid");
      return;
    }

    sessionStorage.setItem(INVITATION_TOKEN_KEY, invitationToken);
    setToken(invitationToken);
    signupForm.setValue("token", invitationToken);
    previewOrganizationInvitation({ token: invitationToken })
      .then((result) => {
        setPreview(result);
        setPreviewError(null);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        sessionStorage.removeItem(INVITATION_TOKEN_KEY);
        setToken("");
        setPreviewError(error instanceof ApiError ? error : null);
        setStatus("invalid");
      });
  }, [signupForm]);

  const finishAccept = async (result: { organizationId: string }) => {
    sessionStorage.removeItem(INVITATION_TOKEN_KEY);
    setToken("");
    setLastUsedOrgId(result.organizationId);
    await queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() });
    router.replace(orgPath(result.organizationId));
  };

  const cancelInvitation = () => {
    sessionStorage.removeItem(INVITATION_TOKEN_KEY);
    setToken("");
    router.replace(session.status === "authenticated" ? "/dashboard" : "/");
  };

  const acceptMutation = useMutation({
    mutationFn: acceptOrganizationInvitation,
    meta: { silent: true },
    onSuccess: finishAccept,
  });

  const signupMutation = useMutation({
    mutationFn: acceptOrganizationInvitationWithSignup,
    meta: { silent: true },
    onSuccess: async (result) => {
      queryClient.setQueryData(queryKeys.auth.profile(), result.user);
      await finishAccept(result);
    },
  });

  if (status === "checking" || session.status === "loading") {
    return (
      <Card role="status">
        <CardHeader className="text-center">
          <Loader2 className="mx-auto mb-2 size-11 animate-spin text-primary" />
          <CardTitle>Checking invitation</CardTitle>
          <CardDescription>Please wait while we validate this invitation.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (status === "invalid") {
    return (
      <Card>
        <CardHeader className="text-center">
          <AlertCircle className="mx-auto mb-2 size-11 text-destructive" />
          <CardTitle>Invitation unavailable</CardTitle>
          <CardDescription>
            This invitation is invalid or expired. Ask the organization for a new invitation.
          </CardDescription>
        </CardHeader>
        {previewError?.code ? (
          <CardContent>
            <Alert variant="destructive">
              <AlertDescription>{previewError.detail}</AlertDescription>
            </Alert>
          </CardContent>
        ) : null}
      </Card>
    );
  }

  if (!preview) {
    return null;
  }

  if (session.status === "authenticated" && session.user) {
    const emailMatches = session.user.email.toLowerCase() === preview.email.toLowerCase();
    if (emailMatches) {
      return (
        <Card>
          <CardHeader className="text-center">
            <UserPlus className="mx-auto mb-2 size-11 text-primary" />
            <CardTitle>Join {preview.organizationName}</CardTitle>
            <CardDescription>
              Join as {preview.role.toLowerCase()} with {session.user.email}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {acceptMutation.error ? (
              <Alert variant="destructive">
                <AlertDescription>
                  {acceptMutation.error instanceof Error
                    ? acceptMutation.error.message
                    : "Unable to accept invitation"}
                </AlertDescription>
              </Alert>
            ) : null}
            <Button
              className="w-full"
              disabled={!token || acceptMutation.isPending}
              onClick={() => acceptMutation.mutate({ token })}
            >
              {acceptMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Joining...
                </>
              ) : (
                `Join ${preview.organizationName}`
              )}
            </Button>
            <Button type="button" variant="outline" className="w-full" onClick={cancelInvitation}>
              Cancel
            </Button>
          </CardContent>
        </Card>
      );
    }

    return (
      <Card>
        <CardHeader className="text-center">
          <AlertCircle className="mx-auto mb-2 size-11 text-destructive" />
          <CardTitle>Wrong account</CardTitle>
          <CardDescription>
            This invitation was sent to {preview.email}, but you are signed in as{" "}
            {session.user.email}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            variant="outline"
            disabled={session.isSigningOut}
            onClick={() => {
              sessionStorage.removeItem(INVITATION_TOKEN_KEY);
              setToken("");
              session.signOut();
            }}
          >
            {session.isSigningOut ? "Signing out..." : "Sign out"}
          </Button>
          <Button type="button" variant="ghost" className="mt-2 w-full" onClick={cancelInvitation}>
            Cancel
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!preview.accountExists) {
    return (
      <Card>
        <CardHeader className="text-center">
          <CardTitle>Create account to join</CardTitle>
          <CardDescription>
            Join {preview.organizationName} as {preview.role.toLowerCase()}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={signupForm.handleSubmit((input) => signupMutation.mutate(input))}
          >
            {signupMutation.error ? (
              <Alert variant="destructive">
                <AlertDescription>
                  {signupMutation.error instanceof Error
                    ? signupMutation.error.message
                    : "Unable to create account"}
                </AlertDescription>
              </Alert>
            ) : null}
            <AuthField id="invitation-email" label="Email" error={undefined}>
              <Input id="invitation-email" type="email" value={preview.email} readOnly disabled />
            </AuthField>
            <AuthField
              id="invitation-name"
              label="Full name"
              error={signupForm.formState.errors.name?.message}
            >
              <Input
                id="invitation-name"
                autoComplete="name"
                aria-invalid={Boolean(signupForm.formState.errors.name)}
                {...signupForm.register("name")}
              />
            </AuthField>
            <AuthField
              id="invitation-password"
              label="Password"
              error={signupForm.formState.errors.password?.message}
              hint={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
            >
              <PasswordInput
                id="invitation-password"
                autoComplete="new-password"
                aria-invalid={Boolean(signupForm.formState.errors.password)}
                {...signupForm.register("password")}
              />
            </AuthField>
            <Button type="submit" className="w-full" disabled={signupMutation.isPending}>
              {signupMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating account...
                </>
              ) : (
                `Join ${preview.organizationName}`
              )}
            </Button>
            <Button type="button" variant="outline" className="w-full" onClick={cancelInvitation}>
              Cancel
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  const loginNext = `/invitations/accept`;
  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle>Sign in to join</CardTitle>
        <CardDescription>
          Sign in as {preview.email} to join {preview.organizationName} as{" "}
          {preview.role.toLowerCase()}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild className="w-full">
          <Link
            href={`/login?next=${encodeURIComponent(loginNext)}&email=${encodeURIComponent(preview.email)}`}
          >
            Sign in
          </Link>
        </Button>
        <Button type="button" variant="ghost" className="mt-2 w-full" onClick={cancelInvitation}>
          Cancel
        </Button>
      </CardContent>
    </Card>
  );
}
