import Link from "next/link";

import { Button } from "../../components/ui/button";

export default function MarketingPage() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl items-center px-6">
      <section className="max-w-3xl space-y-6">
        <p className="text-sm font-medium text-muted-foreground">AI customer support</p>
        <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">
          Support that knows your business.
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          Train a support assistant on your knowledge, deploy it to your website, and hand off
          conversations to your team.
        </p>
        <div className="flex gap-3">
          <Button asChild size="lg">
            <Link href="/register">Start free</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/dashboard">Open dashboard</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
