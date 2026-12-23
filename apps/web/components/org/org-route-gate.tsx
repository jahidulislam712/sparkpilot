"use client";

import { can, Permission } from "@sparkpilot/shared";
import { Loader2 } from "lucide-react";
import { notFound, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { ApiError } from "../../lib/api-client";
import { fetchOrganization } from "../../lib/org-api";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import { useOrg } from "./org-provider";
import { Forbidden } from "../state/forbidden";
import { SuspendedOrganization } from "../state/suspended-organization";

// Inside /dashboard/[orgId] nothing renders until the URL's organization has been verified
// against the user's memberships, so tenant requests are never made for an unverified id.
export function OrgRouteGate({
  children,
  supportEmail,
}: {
  children: ReactNode;
  supportEmail?: string;
}) {
  const { orgId, status, isUnknownOrganization, organization, retry } = useOrg();
  const pathname = usePathname();
  const [suspended, setSuspended] = useState(false);
  const [checkingSuspension, setCheckingSuspension] = useState(false);
  const [suspensionChecked, setSuspensionChecked] = useState(false);

  useEffect(() => {
    setSuspended(false);
    setSuspensionChecked(false);
    if (!isUnknownOrganization || !orgId) {
      return;
    }
    setCheckingSuspension(true);
    void fetchOrganization(orgId)
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === "ORGANIZATION_SUSPENDED") {
          setSuspended(true);
        }
      })
      .finally(() => {
        setCheckingSuspension(false);
        setSuspensionChecked(true);
      });
  }, [isUnknownOrganization, orgId]);

  if (isUnknownOrganization) {
    if (checkingSuspension || !suspensionChecked) {
      return <LoadingOrganization />;
    }
    if (suspended) {
      return <SuspendedOrganization {...(supportEmail === undefined ? {} : { supportEmail })} />;
    }
    notFound();
  }

  if (orgId === null || status === "ready") {
    const requiredPermission = pathname?.endsWith("/members")
      ? Permission.MEMBERS_READ
      : pathname?.endsWith("/settings")
        ? Permission.ORGANIZATION_UPDATE
        : null;
    if (
      requiredPermission &&
      (!organization?.role || !can(organization.role, requiredPermission))
    ) {
      return <Forbidden />;
    }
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

  return <LoadingOrganization />;
}

function LoadingOrganization() {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      Loading organization...
    </div>
  );
}
