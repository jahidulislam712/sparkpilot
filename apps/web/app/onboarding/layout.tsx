import type { ReactNode } from "react";

import { ModeToggle } from "../../components/mode-toggle";
import { OrgProvider } from "../../components/org/org-provider";
import { requireSessionMarker } from "../../lib/server-session";

export default async function OnboardingLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireSessionMarker();

  return (
    <main className="relative grid min-h-screen place-items-center bg-muted/30 px-6 py-10">
      <div className="absolute right-6 top-6">
        <ModeToggle />
      </div>
      <div className="w-full max-w-lg">
        <OrgProvider>{children}</OrgProvider>
      </div>
    </main>
  );
}
