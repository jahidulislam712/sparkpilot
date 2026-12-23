import type { ReactNode } from "react";
import Link from "next/link";
import { cookies } from "next/headers";

import { ModeToggle } from "../../components/mode-toggle";
import { Button } from "../../components/ui/button";
import { SESSION_MARKER_COOKIE } from "../../lib/session-marker";

export default async function MarketingLayout({ children }: Readonly<{ children: ReactNode }>) {
  const cookieStore = await cookies();
  const signedIn = Boolean(cookieStore.get(SESSION_MARKER_COOKIE)?.value);

  return (
    <div className="min-h-screen">
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="font-semibold">
            SparkPilot
          </Link>
          <nav className="flex items-center gap-2" aria-label="Primary navigation">
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link href="/pricing">Pricing</Link>
            </Button>
            <ModeToggle />
            {signedIn ? (
              <Button asChild>
                <Link href="/dashboard">Go to dashboard</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild>
                  <Link href="/register">Get started</Link>
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>
      {children}
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">SparkPilot</p>
          <nav className="flex gap-5 text-sm" aria-label="Footer navigation">
            <Link className="text-muted-foreground hover:text-foreground" href="/pricing">
              Pricing
            </Link>
            <Link className="text-muted-foreground hover:text-foreground" href="/terms">
              Terms
            </Link>
            <Link className="text-muted-foreground hover:text-foreground" href="/privacy">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
