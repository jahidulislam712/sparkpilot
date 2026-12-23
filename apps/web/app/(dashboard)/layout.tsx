import type { ReactNode } from "react";
import Link from "next/link";

import { DashboardNav } from "../../components/dashboard/dashboard-nav";
import { UserMenu } from "../../components/dashboard/user-menu";
import { ModeToggle } from "../../components/mode-toggle";
import { OrgProvider } from "../../components/org/org-provider";
import { OrgSwitcher } from "../../components/org/org-switcher";
import { InvitationBadge } from "../../components/dashboard/invitation-badge";
import { requireSessionMarker } from "../../lib/server-session";
import { ReadOnlyBanner } from "../../components/state/read-only-banner";

export default async function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireSessionMarker();

  return (
    <OrgProvider>
      <div className="min-h-screen md:grid md:grid-cols-[16rem_1fr]">
        <aside className="hidden border-r bg-sidebar text-sidebar-foreground md:flex md:flex-col">
          <div className="flex h-16 items-center border-b border-sidebar-border px-6">
            <Link href="/dashboard" className="font-semibold">
              SparkPilot
            </Link>
          </div>
          <DashboardNav />
        </aside>
        <div className="min-w-0">
          <header className="flex h-16 items-center justify-between border-b px-4 md:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <Link href="/dashboard" className="font-semibold md:hidden">
                SparkPilot
              </Link>
              <OrgSwitcher />
            </div>
            <div className="flex items-center gap-2">
              <InvitationBadge />
              <ModeToggle />
              <UserMenu />
            </div>
          </header>
          <main className="p-4 md:p-6">
            <ReadOnlyBanner />
            {children}
          </main>
        </div>
      </div>
    </OrgProvider>
  );
}
