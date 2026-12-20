"use client";

import { Loader2 } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import { useOrg } from "./org-provider";

// Inside /dashboard/[orgId] nothing renders until the URL's organization has been verified
// against the user's memberships, so tenant requests are never made for an unverified id.
export function OrgRouteGate({ children }: { children: ReactNode }) {
  const { orgId, status, isUnknownOrganization, retry } = useOrg();

  if (isUnknownOrganization) {
    notFound();
  }

  if (orgId === null || status === "ready") {
    return <>{children}</>;
  }

  if (status === "error") {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex items-center justify-between gap-4">
          We could not load your organizations.
          <Button type="button" size="sm" variant="outline" onClick={retry}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      Loading organization...
    </div>
  );
}
