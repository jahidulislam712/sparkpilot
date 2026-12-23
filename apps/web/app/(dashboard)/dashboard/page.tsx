"use client";

import { PlatformRole } from "@sparkpilot/shared";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useOrg } from "../../../components/org/org-provider";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { getLastUsedOrgId } from "../../../lib/last-used-org";
import { orgPath } from "../../../lib/org-paths";
import { resolveLandingOrganization } from "../../../lib/org-resolution";
import { useSession } from "../../../lib/use-session";

export default function DashboardLandingPage() {
  const { status, organizations, retry } = useOrg();
  const { user, status: sessionStatus } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status !== "ready" && status !== "empty") {
      return;
    }
    const target = resolveLandingOrganization(organizations, getLastUsedOrgId());
    if (target) {
      router.replace(orgPath(target.id));
      return;
    }
    if (sessionStatus === "loading") {
      return;
    }
    if (user?.platformRole === PlatformRole.PLATFORM_ADMIN) {
      router.replace("/admin");
      return;
    }
    router.replace("/onboarding");
  }, [status, organizations, router, sessionStatus, user?.platformRole]);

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
      <div role="status" className="text-sm text-muted-foreground">
        Opening your workspace...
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
