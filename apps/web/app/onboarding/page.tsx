"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Building2, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import type { CreateOrganizationInput } from "@sparkpilot/shared";
import { createOrganizationSchema } from "@sparkpilot/shared";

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

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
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
          <CardDescription>
            Invitations arrive by email. Open the invitation link to join a team.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
