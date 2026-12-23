"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";

import { acceptMyInvitation, fetchMyInvitations } from "../../lib/invitation-api";
import { setLastUsedOrgId } from "../../lib/last-used-org";
import { orgPath } from "../../lib/org-paths";
import { queryKeys } from "../../lib/query-keys";
import { useOrg } from "../org/org-provider";
import { Button } from "../ui/button";

export function InvitationBadge() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { orgId } = useOrg();
  const invitations = useQuery({
    queryKey: orgId ? queryKeys.invitations.mine(orgId) : queryKeys.memberships.invitations(),
    queryFn: ({ signal }) =>
      fetchMyInvitations({ signal, ...(orgId ? { organizationId: orgId } : {}) }),
  });
  const acceptInvitation = useMutation({
    mutationFn: acceptMyInvitation,
    meta: { silent: true },
    onSuccess: async (result) => {
      setLastUsedOrgId(result.organizationId);
      await Promise.all([
        ...(orgId
          ? [
              queryClient.invalidateQueries({
                queryKey: queryKeys.invitations.mine(orgId),
              }),
            ]
          : []),
        queryClient.invalidateQueries({ queryKey: queryKeys.memberships.invitations() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.memberships.mine() }),
      ]);
      router.push(orgPath(result.organizationId));
    },
  });

  const count = invitations.data?.data.length ?? 0;
  if (count === 0) {
    return null;
  }

  const first = invitations.data?.data[0];
  return (
    <div className="flex items-center gap-1 rounded-md border px-2 py-1">
      <Mail className="size-4" aria-hidden="true" />
      <span className="text-xs font-medium">{count}</span>
      {first ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2"
          disabled={acceptInvitation.isPending}
          onClick={() => acceptInvitation.mutate(first.id)}
        >
          Accept
        </Button>
      ) : null}
    </div>
  );
}
