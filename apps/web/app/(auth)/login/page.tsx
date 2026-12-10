import Link from "next/link";

import { Button } from "../../../components/ui/button";

export default function LoginPage() {
  return (
    <section className="space-y-6 rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Authentication will be available in the next chunk.
        </p>
      </div>
      <Button asChild className="w-full" variant="outline">
        <Link href="/dashboard">Continue to dashboard</Link>
      </Button>
    </section>
  );
}
