import type { ReactNode } from "react";
import Link from "next/link";
import { Bot, Inbox, LayoutDashboard, Settings, Users } from "lucide-react";

import { UserMenu } from "../../components/dashboard/user-menu";
import { ModeToggle } from "../../components/mode-toggle";
import { requireSessionMarker } from "../../lib/server-session";

const navigation = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/bots", label: "Bots", icon: Bot },
  { href: "/dashboard/inbox", label: "Inbox", icon: Inbox },
  { href: "/dashboard/members", label: "Members", icon: Users },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export default async function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireSessionMarker();

  return (
    <div className="min-h-screen md:grid md:grid-cols-[16rem_1fr]">
      <aside className="hidden border-r bg-sidebar text-sidebar-foreground md:flex md:flex-col">
        <div className="flex h-16 items-center border-b border-sidebar-border px-6">
          <Link href="/dashboard" className="font-semibold">
            SparkPilot
          </Link>
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Dashboard navigation">
          {navigation.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex h-16 items-center justify-between border-b px-4 md:px-6">
          <Link href="/dashboard" className="font-semibold md:hidden">
            SparkPilot
          </Link>
          <span className="hidden text-sm text-muted-foreground md:block">Workspace</span>
          <div className="flex items-center gap-2">
            <ModeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
