"use client";

import { PlatformRole } from "@sparkpilot/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "../../../components/confirm-dialog";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { ApiError } from "../../../lib/api-client";
import {
  disableAdminUser,
  enableAdminUser,
  fetchAdminAuditLogs,
  fetchAdminJobs,
  fetchAdminOrganization,
  fetchAdminOrganizations,
  fetchAdminUsers,
  logoutAdminUser,
  restoreAdminOrganization,
  suspendAdminOrganization,
  unsuspendAdminOrganization,
} from "../../../lib/platform-api";
import { queryKeys } from "../../../lib/query-keys";
import { useSession } from "../../../lib/use-session";

type AdminTab = "organizations" | "users" | "audit" | "jobs";

function errorDetail(error: unknown): string {
  return error instanceof ApiError ? error.detail : "Request failed";
}

export default function PlatformAdminPage() {
  const { user, status: sessionStatus } = useSession();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AdminTab>("organizations");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(null);

  const organizationsQuery = useQuery({
    queryKey: queryKeys.platform.organizations.list({ search, page }),
    queryFn: () => fetchAdminOrganizations(search, page),
    enabled: tab === "organizations" && user?.platformRole === PlatformRole.PLATFORM_ADMIN,
  });
  const organizationDetailQuery = useQuery({
    queryKey: selectedOrganizationId
      ? queryKeys.platform.organizations.detail(selectedOrganizationId)
      : ["platform", "organizations", "detail", null],
    queryFn: () => fetchAdminOrganization(selectedOrganizationId as string),
    enabled:
      tab === "organizations" &&
      selectedOrganizationId !== null &&
      user?.platformRole === PlatformRole.PLATFORM_ADMIN,
  });
  const usersQuery = useQuery({
    queryKey: queryKeys.platform.users.list({ search, page }),
    queryFn: () => fetchAdminUsers(search, page),
    enabled: tab === "users" && user?.platformRole === PlatformRole.PLATFORM_ADMIN,
  });
  const auditQuery = useQuery({
    queryKey: queryKeys.platform.auditLogs.list({ search, page }),
    queryFn: () => fetchAdminAuditLogs(search, page),
    enabled: tab === "audit" && user?.platformRole === PlatformRole.PLATFORM_ADMIN,
  });
  const jobsQuery = useQuery({
    queryKey: queryKeys.platform.jobs.list({ search, page }),
    queryFn: () => fetchAdminJobs(search, page),
    enabled: tab === "jobs" && user?.platformRole === PlatformRole.PLATFORM_ADMIN,
  });

  const organizationMutation = useMutation({
    mutationFn: (input: { id: string; action: "suspend" | "unsuspend" | "restore" }) => {
      if (input.action === "restore") return restoreAdminOrganization(input.id);
      if (input.action === "unsuspend") return unsuspendAdminOrganization(input.id);
      return suspendAdminOrganization(input.id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.platform.organizations.all() });
      toast.success("Organization updated");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  const userMutation = useMutation({
    mutationFn: async (input: { id: string; action: "disable" | "enable" | "logout" }) => {
      if (input.action === "enable") return enableAdminUser(input.id);
      if (input.action === "logout") return logoutAdminUser(input.id);
      return disableAdminUser(input.id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.platform.users.all() });
      toast.success("User updated");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  if (sessionStatus === "loading") {
    return (
      <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="animate-spin" />
        Checking access...
      </div>
    );
  }

  if (user?.platformRole !== PlatformRole.PLATFORM_ADMIN) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Platform administrator access required.</AlertDescription>
      </Alert>
    );
  }

  const tabs: { id: AdminTab; label: string }[] = [
    { id: "organizations", label: "Organizations" },
    { id: "users", label: "Users" },
    { id: "audit", label: "Audit log" },
    { id: "jobs", label: "Jobs" },
  ];

  function switchTab(nextTab: AdminTab) {
    setTab(nextTab);
    setSearch("");
    setPage(1);
  }

  function pageControls(
    pagination:
      | {
          mode: "page";
          page: number;
          totalPages: number;
        }
      | {
          mode: "cursor";
          hasMore: boolean;
        },
  ) {
    const canNext =
      pagination.mode === "page" ? pagination.page < pagination.totalPages : pagination.hasMore;
    const canPrevious = pagination.mode === "page" ? pagination.page > 1 : page > 1;
    return (
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {pagination.mode === "page"
            ? `Page ${pagination.page} of ${pagination.totalPages}`
            : `Page ${page}`}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            disabled={!canPrevious}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPage((value) => value + 1)}
            disabled={!canNext}
          >
            Next
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5" />
          <h1 className="text-2xl font-semibold">Platform administration</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Manage organizations, accounts, audit records, and processing jobs.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            key={item.id}
            type="button"
            variant={tab === item.id ? "default" : "outline"}
            size="sm"
            onClick={() => switchTab(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tabs.find((item) => item.id === tab)?.label}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            aria-label="Search admin records"
            placeholder="Search..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />

          {tab === "organizations" ? (
            organizationsQuery.isPending ? (
              <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="animate-spin" />
                Loading organizations...
              </div>
            ) : organizationsQuery.isError ? (
              <div className="space-y-2">
                <p className="text-sm text-destructive">We could not load organizations.</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void organizationsQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-muted/40">
                      <tr>
                        <th className="px-3 py-2 text-left">Name</th>
                        <th className="px-3 py-2 text-left">Status</th>
                        <th className="px-3 py-2 text-left">Created</th>
                        <th className="px-3 py-2 text-left">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {organizationsQuery.data.data.map((organization) => (
                        <tr key={organization.id} className="border-b last:border-0">
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              className="font-medium underline"
                              onClick={() => setSelectedOrganizationId(organization.id)}
                            >
                              {organization.name}
                            </button>
                            <p className="text-xs text-muted-foreground">{organization.slug}</p>
                          </td>
                          <td className="px-3 py-3">
                            {organization.deletedAt ? "DELETED" : organization.status}
                          </td>
                          <td className="px-3 py-3">
                            {new Date(organization.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-3">
                            {organization.deletedAt ? (
                              <ConfirmDialog
                                title="Restore organization?"
                                description={`Restore ${organization.name} and make it available to its members?`}
                                confirmLabel="Restore"
                                onConfirm={() =>
                                  organizationMutation.mutate({
                                    id: organization.id,
                                    action: "restore",
                                  })
                                }
                              >
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={organizationMutation.isPending}
                                >
                                  Restore
                                </Button>
                              </ConfirmDialog>
                            ) : organization.status === "SUSPENDED" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={organizationMutation.isPending}
                                onClick={() =>
                                  organizationMutation.mutate({
                                    id: organization.id,
                                    action: "unsuspend",
                                  })
                                }
                              >
                                Unsuspend
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={organizationMutation.isPending}
                                onClick={() =>
                                  organizationMutation.mutate({
                                    id: organization.id,
                                    action: "suspend",
                                  })
                                }
                              >
                                Suspend
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {pageControls(organizationsQuery.data.pagination)}

                {selectedOrganizationId ? (
                  organizationDetailQuery.isPending ? (
                    <p className="text-sm text-muted-foreground">Loading organization detail...</p>
                  ) : organizationDetailQuery.isError ? (
                    <p className="text-sm text-destructive">
                      We could not load organization detail.
                    </p>
                  ) : organizationDetailQuery.data ? (
                    <Card>
                      <CardHeader>
                        <CardTitle>{organizationDetailQuery.data.name} detail</CardTitle>
                      </CardHeader>
                      <CardContent className="grid gap-4 md:grid-cols-2">
                        <div>
                          <p className="text-sm font-medium">Members</p>
                          {organizationDetailQuery.data.members.map((member) => (
                            <p key={member.userId} className="text-sm text-muted-foreground">
                              {member.name} ({member.role})
                            </p>
                          ))}
                        </div>
                        <div>
                          <p className="text-sm font-medium">Plan</p>
                          <p className="text-sm text-muted-foreground">
                            {organizationDetailQuery.data.plan?.plan ?? "No plan"}
                          </p>
                          <p className="text-sm font-medium mt-3">Jobs</p>
                          <p className="text-sm text-muted-foreground">
                            {organizationDetailQuery.data.jobsCount} processing jobs
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null
                ) : null}
              </>
            )
          ) : tab === "users" ? (
            usersQuery.isPending ? (
              <p className="text-sm text-muted-foreground">Loading users...</p>
            ) : usersQuery.isError ? (
              <div className="space-y-2">
                <p className="text-sm text-destructive">We could not load users.</p>
                <Button type="button" variant="outline" onClick={() => void usersQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-muted/40">
                      <tr>
                        <th className="px-3 py-2 text-left">Name</th>
                        <th className="px-3 py-2 text-left">Email</th>
                        <th className="px-3 py-2 text-left">Role</th>
                        <th className="px-3 py-2 text-left">Status</th>
                        <th className="px-3 py-2 text-left">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usersQuery.data.data.map((adminUser) => (
                        <tr key={adminUser.id} className="border-b last:border-0">
                          <td className="px-3 py-3">{adminUser.name}</td>
                          <td className="px-3 py-3">{adminUser.email}</td>
                          <td className="px-3 py-3">{adminUser.platformRole}</td>
                          <td className="px-3 py-3">
                            {adminUser.disabledAt ? "Disabled" : "Enabled"}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex gap-2">
                              {adminUser.disabledAt ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={userMutation.isPending}
                                  onClick={() =>
                                    userMutation.mutate({ id: adminUser.id, action: "enable" })
                                  }
                                >
                                  Enable
                                </Button>
                              ) : adminUser.platformRole !== PlatformRole.PLATFORM_ADMIN ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={userMutation.isPending}
                                  onClick={() =>
                                    userMutation.mutate({ id: adminUser.id, action: "disable" })
                                  }
                                >
                                  Disable
                                </Button>
                              ) : null}
                              {adminUser.platformRole !== PlatformRole.PLATFORM_ADMIN ? (
                                <ConfirmDialog
                                  title="Sign out of all devices?"
                                  description={`Sign ${adminUser.name} out of all active sessions?`}
                                  confirmLabel="Sign out"
                                  destructive
                                  onConfirm={() =>
                                    userMutation.mutate({ id: adminUser.id, action: "logout" })
                                  }
                                >
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={userMutation.isPending}
                                  >
                                    Log out
                                  </Button>
                                </ConfirmDialog>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {pageControls(usersQuery.data.pagination)}
              </>
            )
          ) : tab === "audit" ? (
            auditQuery.isPending ? (
              <p className="text-sm text-muted-foreground">Loading audit log...</p>
            ) : auditQuery.isError ? (
              <div className="space-y-2">
                <p className="text-sm text-destructive">We could not load the audit log.</p>
                <Button type="button" variant="outline" onClick={() => void auditQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-muted/40">
                      <tr>
                        <th className="px-3 py-2 text-left">Time</th>
                        <th className="px-3 py-2 text-left">Action</th>
                        <th className="px-3 py-2 text-left">Actor</th>
                        <th className="px-3 py-2 text-left">Target</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditQuery.data.data.map((log) => (
                        <tr key={log.id} className="border-b last:border-0">
                          <td className="px-3 py-3">{new Date(log.createdAt).toLocaleString()}</td>
                          <td className="px-3 py-3">{log.action}</td>
                          <td className="px-3 py-3">{log.actorType}</td>
                          <td className="px-3 py-3">
                            {log.targetType ?? "-"}/{log.targetId ?? "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {pageControls(auditQuery.data.pagination)}
              </>
            )
          ) : jobsQuery.isPending ? (
            <p className="text-sm text-muted-foreground">Loading jobs...</p>
          ) : jobsQuery.isError ? (
            <div className="space-y-2">
              <p className="text-sm text-destructive">We could not load jobs.</p>
              <Button type="button" variant="outline" onClick={() => void jobsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/40">
                    <tr>
                      <th className="px-3 py-2 text-left">Created</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-left">Attempts</th>
                      <th className="px-3 py-2 text-left">Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobsQuery.data.data.map((job) => (
                      <tr key={job.id} className="border-b last:border-0">
                        <td className="px-3 py-3">
                          {job.createdAt ? new Date(job.createdAt).toLocaleString() : "-"}
                        </td>
                        <td className="px-3 py-3">{job.type}</td>
                        <td className="px-3 py-3">{job.status}</td>
                        <td className="px-3 py-3">
                          {job.attempts}/{job.maxAttempts}
                        </td>
                        <td className="max-w-64 truncate px-3 py-3">{job.error ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pageControls(jobsQuery.data.pagination)}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
