"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  MemberRole,
  Permission,
  createOrganizationInvitationSchema,
  type CreateOrganizationInvitationInput,
  type OrganizationMemberListResource,
} from "@sparkpilot/shared";
import { ArrowUpDown, Loader2, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ConfirmDialog } from "../../../../../components/confirm-dialog";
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
import {
  changeOrganizationMemberRole,
  createOrganizationInvitation,
  fetchOrganizationInvitations,
  fetchOrganizationMembers,
  removeOrganizationMember,
  revokeOrganizationInvitation,
} from "../../../../../lib/member-api";
import { queryKeys } from "../../../../../lib/query-keys";

function errorDetail(error: unknown): string {
  return error instanceof ApiError ? error.detail : "Request failed";
}

export default function MembersPage() {
  const { organization, role } = useOrg();
  const orgId = organization?.id;
  const queryClient = useQueryClient();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filter, setFilter] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);

  const membersQuery = useQuery({
    queryKey: orgId ? queryKeys.members.list(orgId) : ["members", "disabled"],
    queryFn: () => fetchOrganizationMembers(orgId as string),
    enabled: orgId !== undefined,
  });
  const invitationsQuery = useQuery({
    queryKey: orgId ? queryKeys.members.invitations(orgId) : ["invitations", "disabled"],
    queryFn: () => fetchOrganizationInvitations(orgId as string),
    enabled: orgId !== undefined,
  });

  const roleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: MemberRole }) =>
      changeOrganizationMemberRole(orgId as string, memberId, { role }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.members.list(orgId as string) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() });
      toast.success("Member role updated");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  const removeMutation = useMutation({
    mutationFn: (memberId: string) => removeOrganizationMember(orgId as string, memberId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.members.list(orgId as string) });
      toast.success("Member removed");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  const inviteForm = useForm<CreateOrganizationInvitationInput>({
    resolver: zodResolver(createOrganizationInvitationSchema),
    defaultValues: { email: "", role: MemberRole.AGENT },
  });

  const inviteMutation = useMutation({
    mutationFn: (input: CreateOrganizationInvitationInput) =>
      createOrganizationInvitation(orgId as string, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.members.invitations(orgId as string),
      });
      inviteForm.reset();
      setInviteOpen(false);
      toast.success("Invitation sent");
    },
    onError: (error) => {
      inviteForm.setError("root", { message: errorDetail(error) });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (invitationId: string) =>
      revokeOrganizationInvitation(orgId as string, invitationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.members.invitations(orgId as string),
      });
      toast.success("Invitation revoked");
    },
    onError: (error) => toast.error(errorDetail(error)),
  });

  const columns = useMemo<ColumnDef<OrganizationMemberListResource>[]>(
    () => [
      {
        accessorKey: "name",
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Name
            <ArrowUpDown />
          </Button>
        ),
      },
      {
        accessorKey: "email",
        header: "Email",
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => (
          <Can
            permission={Permission.MEMBERS_CHANGE_ROLE}
            fallback={<span>{row.original.role}</span>}
          >
            <select
              aria-label={`Role for ${row.original.name}`}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={row.original.role}
              disabled={roleMutation.isPending}
              onChange={(event) =>
                roleMutation.mutate({
                  memberId: row.original.userId,
                  role: event.target.value as MemberRole,
                })
              }
            >
              {[MemberRole.ADMIN, MemberRole.AGENT, MemberRole.VIEWER].map((memberRole) => (
                <option key={memberRole} value={memberRole}>
                  {memberRole}
                </option>
              ))}
            </select>
          </Can>
        ),
      },
      {
        accessorKey: "joinedAt",
        header: "Joined",
        cell: ({ row }) => new Date(row.original.joinedAt).toLocaleDateString(),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex gap-2">
            {role === MemberRole.OWNER && row.original.role !== MemberRole.OWNER && (
              <ConfirmDialog
                title="Make owner?"
                description={`Transfer ownership to ${row.original.name}? You will become an ADMIN.`}
                confirmLabel="Make owner"
                onConfirm={() =>
                  roleMutation.mutate({
                    memberId: row.original.userId,
                    role: MemberRole.OWNER,
                  })
                }
              >
                <Button type="button" variant="outline" size="sm" disabled={roleMutation.isPending}>
                  Make owner
                </Button>
              </ConfirmDialog>
            )}
            <Can permission={Permission.MEMBERS_REMOVE}>
              <ConfirmDialog
                title="Remove member?"
                description={`Are you sure you want to remove ${row.original.name} from this organization?`}
                confirmLabel="Remove"
                destructive
                onConfirm={() => removeMutation.mutate(row.original.userId)}
              >
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={removeMutation.isPending}
                >
                  Remove
                </Button>
              </ConfirmDialog>
            </Can>
          </div>
        ),
      },
    ],
    [removeMutation, roleMutation],
  );

  const table = useReactTable({
    data: membersQuery.data?.data ?? [],
    columns,
    state: { sorting, globalFilter: filter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });

  if (!orgId) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Members</h1>
          <p className="text-sm text-muted-foreground">{organization.name}</p>
        </div>
        <Can permission={Permission.MEMBERS_INVITE}>
          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogTrigger asChild>
              <Button type="button">
                <UserPlus />
                Invite member
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite a member</DialogTitle>
                <DialogDescription>Send an invitation to join this organization.</DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                onSubmit={inviteForm.handleSubmit((input) => inviteMutation.mutate(input))}
              >
                <div className="space-y-2">
                  <Label htmlFor="invite-email">Email</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    autoComplete="email"
                    {...inviteForm.register("email")}
                  />
                  {inviteForm.formState.errors.email && (
                    <p className="text-sm text-destructive">
                      {inviteForm.formState.errors.email.message}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="invite-role">Role</Label>
                  <select
                    id="invite-role"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    {...inviteForm.register("role")}
                  >
                    {[MemberRole.ADMIN, MemberRole.AGENT, MemberRole.VIEWER].map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </div>
                {inviteForm.formState.errors.root && (
                  <p className="text-sm text-destructive">
                    {inviteForm.formState.errors.root.message}
                  </p>
                )}
                <DialogFooter>
                  <DialogTrigger asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </DialogTrigger>
                  <Button type="submit" disabled={inviteMutation.isPending}>
                    {inviteMutation.isPending && <Loader2 className="animate-spin" />}
                    Send invitation
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </Can>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization members</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            aria-label="Filter members"
            placeholder="Filter members..."
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          {membersQuery.isPending ? (
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="animate-spin" />
              Loading members...
            </div>
          ) : membersQuery.isError ? (
            <div className="space-y-2">
              <p className="text-sm text-destructive">We could not load members.</p>
              <Button type="button" variant="outline" onClick={() => void membersQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <>
              {membersQuery.data?.data.length === 0 ? (
                <div className="rounded-md border border-dashed px-6 py-10 text-center">
                  <p className="font-medium">No teammates yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Invite someone to start collaborating.
                  </p>
                  <Can permission={Permission.MEMBERS_INVITE}>
                    <Button
                      type="button"
                      className="mt-4"
                      size="sm"
                      onClick={() => setInviteOpen(true)}
                    >
                      <UserPlus />
                      Invite your first teammate
                    </Button>
                  </Can>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead className="border-b bg-muted/40">
                        {table.getHeaderGroups().map((headerGroup) => (
                          <tr key={headerGroup.id}>
                            {headerGroup.headers.map((header) => (
                              <th key={header.id} className="px-3 py-2 text-left font-medium">
                                {header.isPlaceholder
                                  ? null
                                  : flexRender(header.column.columnDef.header, header.getContext())}
                              </th>
                            ))}
                          </tr>
                        ))}
                      </thead>
                      <tbody>
                        {table.getRowModel().rows.map((row) => (
                          <tr key={row.id} className="border-b last:border-0">
                            {row.getVisibleCells().map((cell) => (
                              <td key={cell.id} className="px-3 py-3">
                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {table.getRowModel().rows.length === 0 && (
                    <p className="text-sm text-muted-foreground">No members match your filter.</p>
                  )}
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Can permission={Permission.MEMBERS_READ}>
        <Card>
          <CardHeader>
            <CardTitle>Pending invitations</CardTitle>
          </CardHeader>
          <CardContent>
            {invitationsQuery.isPending ? (
              <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="animate-spin" />
                Loading invitations...
              </div>
            ) : invitationsQuery.isError ? (
              <div className="space-y-2">
                <p className="text-sm text-destructive">We could not load invitations.</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void invitationsQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : invitationsQuery.data?.data.length ? (
              <div className="divide-y rounded-md border">
                {invitationsQuery.data.data.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="flex items-center justify-between gap-4 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{invitation.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {invitation.role} · expires{" "}
                        {new Date(invitation.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Can permission={Permission.MEMBERS_INVITE}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={revokeMutation.isPending}
                        onClick={() => revokeMutation.mutate(invitation.id)}
                      >
                        Revoke
                      </Button>
                    </Can>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed px-6 py-8 text-center">
                <p className="font-medium">No pending invitations</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Invite someone to join this organization.
                </p>
                <Can permission={Permission.MEMBERS_INVITE}>
                  <Button
                    type="button"
                    className="mt-4"
                    size="sm"
                    onClick={() => setInviteOpen(true)}
                  >
                    <UserPlus />
                    Invite your first teammate
                  </Button>
                </Can>
              </div>
            )}
          </CardContent>
        </Card>
      </Can>
    </div>
  );
}
