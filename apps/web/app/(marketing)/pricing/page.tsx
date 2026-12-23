import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "../../../components/ui/button";

export const metadata: Metadata = {
  title: "Pricing",
  description: "SparkPilot pricing plans.",
};

export default function PricingPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-20">
      <section className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-medium text-muted-foreground">Pricing</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Plans for every support team</h1>
        <p className="mt-5 text-lg text-muted-foreground">
          Final plans and limits are coming soon.
        </p>
      </section>
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {[
          ["Starter", "For validating your first support bot"],
          ["Team", "For support teams with shared workflows"],
          ["Scale", "For larger organizations and custom needs"],
        ].map(([name, description]) => (
          <article key={name} className="flex min-h-72 flex-col rounded-lg border bg-card p-6">
            <h2 className="text-xl font-semibold">{name}</h2>
            <p className="mt-3 text-muted-foreground">{description}</p>
            <p className="mt-8 text-3xl font-semibold">Pricing soon</p>
            <Button asChild className="mt-auto">
              <Link href="/register">Start free</Link>
            </Button>
          </article>
        ))}
      </div>
    </main>
  );
}
