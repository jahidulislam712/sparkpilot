import Link from "next/link";

import { Button } from "../ui/button";

export function Forbidden() {
  return (
    <main className="grid min-h-[50vh] place-items-center px-6">
      <div className="space-y-4 text-center">
        <h1 className="text-2xl font-semibold">Forbidden</h1>
        <p className="text-sm text-muted-foreground">
          You do not have permission to open this page.
        </p>
        <Button asChild>
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    </main>
  );
}
