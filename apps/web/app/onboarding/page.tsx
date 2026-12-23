"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Building2, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import type { CreateOrganizationInput } from "@sparkpilot/shared";
import { createOrganizationSchema } from "@sparkpilot/shared";

import { useOrg } from "../../components/org/org-provider";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { applyApiFormErrors, type NormalizedFormError } from "../../lib/form-errors";
import { setLastUsedOrgId } from "../../lib/last-used-org";
import { orgPath } from "../../lib/org-paths";
import { createOrganization } from "../../lib/org-api";
import { queryKeys } from "../../lib/query-keys";
import { acceptMyInvitation, fetchMyInvitations } from "../../lib/invitation-api";

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { status, retry } = useOrg();
  const invitations = useQuery({
    queryKey: queryKeys.memberships.invitations(),
    queryFn: ({ signal }) => fetchMyInvitations({ signal }),
  });
  const acceptInvitation = useMutation({
    mutationFn: acceptMyInvitation,
    meta: { silent: true },
    onSuccess: async (result) => {
      setLastUsedOrgId(result.organizationId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.memberships.invitations() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() }),
      ]);
      router.push(orgPath(result.organizationId));
    },
  });
  const form = useForm<CreateOrganizationInput>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: { name: "" },
  });

  const mutation = useMutation({
    mutationFn: createOrganization,
    meta: { silent: true },
    onSuccess: async (organization) => {
      setLastUsedOrgId(organization.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() });
      router.push(orgPath(organization.id));
    },
  });

  const onSubmit = form.handleSubmit((input) => {
    if (mutation.isPending) {
      return;
    }
    mutation.mutate(input);
  });

  const formError: NormalizedFormError | null =
    mutation.error instanceof Error
      ? applyApiFormErrors(mutation.error, form.setError, new Set(["name"]))
      : null;

  return (
    <div className="space-y-4">
      {status === "empty" ? (
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">No organization</h1>
          <p className="text-sm text-muted-foreground">
            You are not a member of any organization yet. Create one or open an invitation from your
            email.
          </p>
        </div>
      ) : null}
      {status === "error" ? (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-4">
            We could not load your organizations.
            <Button type="button" size="sm" variant="outline" onClick={retry}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Building2 className="size-5" />
          </div>
          <CardTitle>Create organization</CardTitle>
          <CardDescription>Create a workspace for your team.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" noValidate onSubmit={onSubmit}>
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError.message}</AlertDescription>
              </Alert>
            ) : null}
            <div className="space-y-2">
              <label htmlFor="organization-name" className="text-sm font-medium">
                Organization name
              </label>
              <Input
                id="organization-name"
                aria-invalid={!!form.formState.errors.name}
                {...form.register("name")}
              />
              {form.formState.errors.name ? (
                <p id="organization-name-error" className="text-sm text-destructive">
                  {form.formState.errors.name.message}
                </p>
              ) : null}
            </div>
            <Button type="submit" disabled={mutation.isPending} className="w-full">
              {mutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create organization"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-secondary">
            <Mail className="size-5" />
          </div>
          <CardTitle className="text-xl">Join an organization</CardTitle>
          <CardDescription>Pending invitations for your verified email.</CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.isPending ? (
            <p className="text-sm text-muted-foreground">Loading invitations...</p>
          ) : invitations.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex items-center justify-between gap-4">
                Could not load invitations.
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => invitations.refetch()}
                >
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : invitations.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Invitations arrive by email. Open the invitation link or wait for a pending one here.
            </p>
          ) : (
            <div className="space-y-3">
              {invitations.data.data.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex items-center justify-between gap-3 rounded-md border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{invitation.organizationName}</p>
                    <p className="text-xs text-muted-foreground">Join as {invitation.role}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={acceptInvitation.isPending}
                    onClick={() => acceptInvitation.mutate(invitation.id)}
                  >
                    Accept
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
