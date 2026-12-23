"use client";

import { MemberRole, Permission } from "@sparkpilot/shared";
import { useQuery } from "@tanstack/react-query";
import { Bot, Inbox, UserPlus, Users } from "lucide-react";
import Link from "next/link";

import { Can, useCan, useOrg } from "../../../../../components/org/org-provider";
import { Button } from "../../../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../../../components/ui/card";
import { fetchOrganizationMembers } from "../../../../../lib/member-api";
import { orgPath } from "../../../../../lib/org-paths";
import { queryKeys } from "../../../../../lib/query-keys";

export default function DashboardPage() {
  const { organization, role } = useOrg();
  const can = useCan();
  const orgId = organization?.id;
  const canReadMembers = can(Permission.MEMBERS_READ);

  const membersQuery = useQuery({
    queryKey: orgId ? queryKeys.members.list(orgId) : ["members", "disabled"],
    queryFn: () => fetchOrganizationMembers(orgId as string),
    enabled: orgId !== undefined && canReadMembers,
  });

  if (!organization || !role) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{organization.name}</h1>
          <p className="text-sm text-muted-foreground">Organization overview</p>
        </div>
        <span className="rounded-full border bg-muted px-3 py-1 text-xs font-semibold">{role}</span>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {canReadMembers && (
          <Card className="gap-2 py-5">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" />
                Team
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5">
              <p className="text-2xl font-semibold">
                {membersQuery.isPending ? "--" : (membersQuery.data?.meta.total ?? 0)}
              </p>
              <p className="text-sm text-muted-foreground">Members</p>
            </CardContent>
          </Card>
        )}

        <Can permission={Permission.CONVERSATIONS_READ}>
          <Card className="gap-2 py-5">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-base">
                <Inbox className="h-4 w-4" />
                Inbox
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5">
              <Button type="button" variant="outline" size="sm" asChild>
                <Link href={orgPath(orgId as string, "/inbox")}>Open inbox</Link>
              </Button>
            </CardContent>
          </Card>
        </Can>

        <Card className="gap-2 py-5">
          <CardHeader className="px-5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-4 w-4" />
              Bots
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5">
            <Can
              permission={Permission.BOTS_CREATE}
              fallback={
                <p className="text-sm text-muted-foreground">
                  {role === MemberRole.VIEWER ? "Read-only bot summary" : "Bots available soon"}
                </p>
              }
            >
              <Button type="button" size="sm" disabled title="Available after P8">
                <Bot className="h-4 w-4" />
                Create bot
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">Available after P8</p>
            </Can>
          </CardContent>
        </Card>

        <Can permission={Permission.MEMBERS_INVITE}>
          <Card className="gap-2 py-5">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4" />
                Team
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5">
              <Button type="button" size="sm" asChild>
                <Link href={orgPath(orgId as string, "/members")}>Invite member</Link>
              </Button>
            </CardContent>
          </Card>
        </Can>
      </section>

      {role === MemberRole.VIEWER && (
        <Card>
          <CardHeader>
            <CardTitle>Read-only summary</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              You can view organization resources, but cannot change members or settings.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
