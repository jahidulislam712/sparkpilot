import type { ReactNode } from "react";
import Link from "next/link";

import { ModeToggle } from "../../components/mode-toggle";
import { Button } from "../../components/ui/button";

export default function MarketingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="min-h-screen">
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="font-semibold">
            SparkPilot
          </Link>
          <nav className="flex items-center gap-2" aria-label="Primary navigation">
            <ModeToggle />
            <Button asChild variant="ghost">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/register">Get started</Link>
            </Button>
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
