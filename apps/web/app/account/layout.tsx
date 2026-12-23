import type { ReactNode } from "react";
import Link from "next/link";

import { UserMenu } from "../../components/dashboard/user-menu";
import { ModeToggle } from "../../components/mode-toggle";
import { requireSessionMarker } from "../../lib/server-session";

export default async function AccountLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireSessionMarker();

  return (
    <div className="min-h-screen">
      <header className="flex h-16 items-center justify-between border-r border-border px-4 md:px-6">
        <Link href="/dashboard" className="font-semibold">
          SparkPilot
        </Link>
        <div className="flex items-center gap-2">
          <ModeToggle />
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl p-4 md:p-6">{children}</main>
    </div>
  );
}
