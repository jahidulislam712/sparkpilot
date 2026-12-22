"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useOrg } from "../../../components/org/org-provider";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { getLastUsedOrgId } from "../../../lib/last-used-org";
import { orgPath } from "../../../lib/org-paths";
import { resolveLandingOrganization } from "../../../lib/org-resolution";

export default function DashboardLandingPage() {
  const { status, organizations, retry } = useOrg();
  const router = useRouter();

  useEffect(() => {
    if (status !== "ready") {
      return;
    }
    const target = resolveLandingOrganization(organizations, getLastUsedOrgId());
    if (target) {
      router.replace(orgPath(target.id));
    }
  }, [status, organizations, router]);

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

  if (status === "empty") {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Welcome to SparkPilot</h1>
        <p className="text-sm text-muted-foreground">
          You are not a member of any organization yet. Ask an owner to invite you.
        </p>
      </div>
    );
  }

  return (
    <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      Opening your workspace...
    </div>
  );
}
