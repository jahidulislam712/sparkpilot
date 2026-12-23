import type { ReactNode } from "react";
import Link from "next/link";

import { UserMenu } from "../../components/dashboard/user-menu";
import { ModeToggle } from "../../components/mode-toggle";
import { OrgProvider } from "../../components/org/org-provider";
import { requireSessionMarker } from "../../lib/server-session";
import { InvitationBadge } from "../../components/dashboard/invitation-badge";

export default async function OnboardingLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireSessionMarker();

  return (
    <OrgProvider>
      <div className="min-h-screen bg-muted/30">
        <header className="flex h-16 items-center justify-between border-b px-6">
          <Link href="/dashboard" className="font-semibold">
            SparkPilot
          </Link>
          <div className="flex items-center gap-2">
            <InvitationBadge />
            <ModeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="grid min-h-[calc(100vh-4rem)] place-items-center px-6 py-10">
          <div className="w-full max-w-lg">{children}</div>
        </main>
      </div>
    </OrgProvider>
  );
}
