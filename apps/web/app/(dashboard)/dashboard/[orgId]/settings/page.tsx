"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Can, useOrg } from "../../../../../components/org/org-provider";
import { Button } from "../../../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../../../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../../../../components/ui/dialog";
import { Input } from "../../../../../components/ui/input";
import { Label } from "../../../../../components/ui/label";
import { ApiError } from "../../../../../lib/api-client";
import { fetchOrganizationAuditLogs } from "../../../../../lib/audit-api";
import { deleteOrganization, updateOrganization } from "../../../../../lib/org-api";
import { queryKeys } from "../../../../../lib/query-keys";
import { Permission } from "@sparkpilot/shared";

function errorDetail(error: unknown): string {
  return error instanceof ApiError ? error.detail : "Request failed";
}

export default function OrganizationSettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { organization, orgId, role } = useOrg();
  const [name, setName] = useState(organization?.name ?? "");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  const auditQuery = useQuery({
    queryKey: orgId
      ? queryKeys.auditLogs.list(orgId, { action, from, to, page })
      : ["audit-logs", "disabled"],
    queryFn: () =>
      fetchOrganizationAuditLogs(orgId as string, {
        ...(action ? { action } : {}),
        ...(from ? { from: new Date(from).toISOString() } : {}),
        ...(to ? { to: new Date(to).toISOString() } : {}),
        page,
        limit: 20,
      }),
    enabled: orgId !== undefined && (role === "OWNER" || role === "ADMIN"),
  });

  const updateMutation = useMutation({
    mutationFn: () => updateOrganization(orgId as string, { name: name.trim() }),
    onSuccess: async (updated) => {
      setName(updated.name);
      await queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.detail(orgId as string),
      });
      toast.success("Organization name updated");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteOrganization(orgId as string),
    onSuccess: async () => {
      setDeleteOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.memberships.deletedOrganizations(),
      });
      toast.success("Organization deleted");
      router.push("/account");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  if (!organization) {
    return null;
  }

  const restoreDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Organization settings</h1>
        <p className="text-sm text-muted-foreground">{organization.name}</p>
      </div>

      <Can permission={Permission.ORGANIZATION_UPDATE}>
        <Card>
          <CardHeader>
            <CardTitle>Organization details</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="max-w-xl space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (name.trim()) updateMutation.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="organization-name">Name</Label>
                <Input
                  id="organization-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="organization-slug">Slug</Label>
                <Input
                  id="organization-slug"
                  value={organization.slug}
                  readOnly
                  className="bg-muted"
                />
              </div>
              <Button type="submit" disabled={updateMutation.isPending || !name.trim()}>
                {updateMutation.isPending && <Loader2 className="animate-spin" />}
                Save name
              </Button>
            </form>
          </CardContent>
        </Card>
      </Can>

      <Can permission={Permission.AUDIT_LOGS_READ}>
        <Card>
          <CardHeader>
            <CardTitle>Audit log</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="audit-action">Action</Label>
                <Input
                  id="audit-action"
                  value={action}
                  placeholder="member.role_changed"
                  onChange={(event) => {
                    setAction(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="audit-from">From</Label>
                <Input
                  id="audit-from"
                  type="datetime-local"
                  value={from}
                  onChange={(event) => {
                    setFrom(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="audit-to">To</Label>
                <Input
                  id="audit-to"
                  type="datetime-local"
                  value={to}
                  onChange={(event) => {
                    setTo(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>

            {auditQuery.isPending ? (
              <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="animate-spin" />
                Loading audit log...
              </div>
            ) : auditQuery.isError ? (
              <p className="text-sm text-destructive">We could not load the audit log.</p>
            ) : (
              <>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-muted/40">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium">Action</th>
                        <th className="px-3 py-2 text-left font-medium">Actor</th>
                        <th className="px-3 py-2 text-left font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditQuery.data.data.map((log) => (
                        <tr key={log.id} className="border-b last:border-0">
                          <td className="px-3 py-3">{log.action}</td>
                          <td className="px-3 py-3">{log.actorId ?? log.actorType}</td>
                          <td className="px-3 py-3">{new Date(log.createdAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {auditQuery.data.data.length === 0 && (
                  <p className="text-sm text-muted-foreground">No audit rows match the filters.</p>
                )}
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    Page {page} of {auditQuery.data.pagination.totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                      disabled={!auditQuery.data.pagination.hasPreviousPage}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((value) => value + 1)}
                      disabled={!auditQuery.data.pagination.hasNextPage}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </Can>

      {role === "OWNER" && (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">
              Deleting this organization starts a 30-day restore window. Restore deadline:{" "}
              {restoreDeadline.toLocaleString()}.
            </p>
            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <DialogTrigger asChild>
                <Button type="button" variant="destructive">
                  Delete organization
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete {organization.name}?</DialogTitle>
                  <DialogDescription>
                    Type the organization name exactly to confirm deletion.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-2">
                  <Label htmlFor="delete-confirmation">Organization name</Label>
                  <Input
                    id="delete-confirmation"
                    value={deleteConfirmation}
                    onChange={(event) => setDeleteConfirmation(event.target.value)}
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleteConfirmation !== organization.name || deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate()}
                  >
                    {deleteMutation.isPending && <Loader2 className="animate-spin" />}
                    Delete
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
