"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import {
  changePasswordSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type UpdateProfileInput,
} from "@sparkpilot/shared";

import { ConfirmDialog } from "../../components/confirm-dialog";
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
import { endApiSession } from "../../lib/api-client";
import { changePassword, logoutAllDevices, updateProfile } from "../../lib/auth-api";
import { clearLastUsedOrgId } from "../../lib/last-used-org";
import {
  fetchDeletedOrganizations,
  fetchMyOrganizations,
  leaveOrganization,
  restoreOrganization,
} from "../../lib/org-api";
import { orgPath } from "../../lib/org-paths";
import { queryKeys } from "../../lib/query-keys";
import { useSession } from "../../lib/use-session";

export default function AccountPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, status } = useSession();

  const organizations = useQuery({
    queryKey: queryKeys.memberships.mine(),
    queryFn: ({ signal }) => fetchMyOrganizations({ signal }),
  });
  const deletedOrganizations = useQuery({
    queryKey: queryKeys.memberships.deletedOrganizations(),
    queryFn: ({ signal }) => fetchDeletedOrganizations({ signal }),
  });

  const profileForm = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    values: user ? { name: user.name } : { name: "" },
  });
  const profileMutation = useMutation({
    mutationFn: updateProfile,
    meta: { silent: true },
    onSuccess: async (profile) => {
      profileForm.reset({ name: profile.name });
      await queryClient.setQueryData(queryKeys.auth.profile(), profile);
    },
  });

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });
  const passwordMutation = useMutation({
    mutationFn: changePassword,
    meta: { silent: true },
    onSuccess: () => passwordForm.reset(),
  });

  const leaveMutation = useMutation({
    mutationFn: leaveOrganization,
    meta: { silent: true },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() });
    },
  });
  const restoreMutation = useMutation({
    mutationFn: restoreOrganization,
    meta: { silent: true },
    onSuccess: async (organization) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.memberships.deletedOrganizations() }),
      ]);
      router.push(orgPath(organization.id));
    },
  });
  const logoutAllMutation = useMutation({
    mutationFn: logoutAllDevices,
    onSuccess: () => {
      endApiSession();
      clearLastUsedOrgId();
      queryClient.clear();
      router.replace("/login");
    },
  });

  if (status === "loading") {
    return (
      <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Loading account...
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Account</h1>
        <p className="text-sm text-muted-foreground">Manage your profile and security.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="account-email" className="text-sm font-medium">
              Email
            </label>
            <div className="flex gap-2">
              <Input id="account-email" value={user.email} readOnly />
              <span className="flex items-center rounded-md bg-primary/10 px-2 text-xs font-medium text-primary">
                Verified
              </span>
            </div>
          </div>
          <form
            className="space-y-3"
            noValidate
            onSubmit={profileForm.handleSubmit((input) => profileMutation.mutate(input))}
          >
            <div className="space-y-2">
              <label htmlFor="account-name" className="text-sm font-medium">
                Name
              </label>
              <Input id="account-name" {...profileForm.register("name")} />
            </div>
            {profileMutation.error instanceof Error ? (
              <Alert variant="destructive">
                <AlertDescription>{profileMutation.error.message}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" disabled={profileMutation.isPending}>
              {profileMutation.isPending ? "Saving..." : "Save name"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Change your password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-3"
            noValidate
            onSubmit={passwordForm.handleSubmit((input) => passwordMutation.mutate(input))}
          >
            <div className="space-y-2">
              <label htmlFor="current-password" className="text-sm font-medium">
                Current password
              </label>
              <Input
                id="current-password"
                type="password"
                {...passwordForm.register("currentPassword")}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="new-password" className="text-sm font-medium">
                New password
              </label>
              <Input id="new-password" type="password" {...passwordForm.register("newPassword")} />
            </div>
            {passwordMutation.error instanceof Error ? (
              <Alert variant="destructive">
                <AlertDescription>{passwordMutation.error.message}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" disabled={passwordMutation.isPending}>
              {passwordMutation.isPending ? "Changing..." : "Change password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>My organizations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {organizations.isPending ? (
            <p className="text-sm text-muted-foreground">Loading organizations...</p>
          ) : organizations.isError ? (
            <Alert variant="destructive">
              <AlertDescription>Could not load organizations.</AlertDescription>
            </Alert>
          ) : organizations.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No organizations.</p>
          ) : (
            organizations.data.data.map((organization) => (
              <div
                key={organization.id}
                className="flex items-center justify-between gap-3 rounded-md border p-3"
              >
                <div>
                  <p className="text-sm font-medium">{organization.name}</p>
                  <p className="text-xs text-muted-foreground">{organization.role}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => router.push(orgPath(organization.id))}
                  >
                    Open
                  </Button>
                  <ConfirmDialog
                    title="Leave organization?"
                    description={`Leave ${organization.name}? You will lose access.`}
                    confirmLabel="Leave"
                    destructive
                    onConfirm={() => leaveMutation.mutate(organization.id)}
                  >
                    <Button size="sm" variant="destructive">
                      Leave
                    </Button>
                  </ConfirmDialog>
                </div>
              </div>
            ))
          )}
          {leaveMutation.error instanceof Error ? (
            <Alert variant="destructive">
              <AlertDescription>{leaveMutation.error.message}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recently deleted organizations</CardTitle>
          <CardDescription>
            Owner organizations available within the restore window.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {deletedOrganizations.isPending ? (
            <p className="text-sm text-muted-foreground">Loading deleted organizations...</p>
          ) : deletedOrganizations.isError ? (
            <Alert variant="destructive">
              <AlertDescription>Could not load deleted organizations.</AlertDescription>
            </Alert>
          ) : deletedOrganizations.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recently deleted organizations.</p>
          ) : (
            deletedOrganizations.data.data.map((organization) => (
              <div
                key={organization.id}
                className="flex items-center justify-between gap-3 rounded-md border p-3"
              >
                <div>
                  <p className="text-sm font-medium">{organization.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Restore by {new Date(organization.purgeAfter).toLocaleString()}
                  </p>
                </div>
                <ConfirmDialog
                  title="Restore organization?"
                  description={`Restore ${organization.name}?`}
                  confirmLabel="Restore"
                  onConfirm={() => restoreMutation.mutate(organization.id)}
                >
                  <Button size="sm" variant="outline">
                    Restore
                  </Button>
                </ConfirmDialog>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sessions</CardTitle>
          <CardDescription>Sign out everywhere on this account.</CardDescription>
        </CardHeader>
        <CardContent>
          <ConfirmDialog
            title="Sign out of all devices?"
            description="This revokes every active session for your account."
            confirmLabel="Sign out everywhere"
            destructive
            onConfirm={() => logoutAllMutation.mutate()}
          >
            <Button variant="destructive" disabled={logoutAllMutation.isPending}>
              Sign out of all devices
            </Button>
          </ConfirmDialog>
        </CardContent>
      </Card>
    </div>
  );
}
