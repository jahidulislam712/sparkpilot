import Link from "next/link";
import type { Metadata } from "next";

import { Button } from "../../components/ui/button";

export const metadata: Metadata = {
  title: "SparkPilot - AI customer support",
  description: "Train a support assistant on your knowledge and help every customer faster.",
};

export default function MarketingPage() {
  return (
    <main>
      <section className="mx-auto flex min-h-[calc(100vh-9rem)] max-w-6xl items-center px-6 py-20">
        <div className="max-w-3xl space-y-6">
          <p className="text-sm font-medium text-muted-foreground">AI customer support</p>
          <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">
            Support that knows your business.
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            Train a support assistant on your knowledge, deploy it to your website, and hand off
            conversations to your team.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/register">Start free</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/pricing">View pricing</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-6xl space-y-10 px-6 py-20">
          <h2 className="text-3xl font-semibold">One assistant, every stage of support</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              [
                "Use your knowledge",
                "Upload documents and articles, then answer from verified business context.",
              ],
              [
                "Deploy anywhere",
                "Embed a focused chat widget on your website or hosted help page.",
              ],
              [
                "Keep humans in control",
                "Hand complex conversations to agents with conversation context intact.",
              ],
            ].map(([title, description]) => (
              <article key={title} className="rounded-lg border bg-card p-6">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-3 text-sm text-muted-foreground">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-10 px-6 py-20">
        <h2 className="text-3xl font-semibold">How it works</h2>
        <ol className="grid gap-6 md:grid-cols-3">
          {[
            ["1", "Create", "Set up your organization and support bot."],
            ["2", "Teach", "Add your knowledge and configure the assistant."],
            ["3", "Launch", "Embed SparkPilot and monitor conversations."],
          ].map(([step, title, description]) => (
            <li key={step} className="space-y-3">
              <span className="text-sm font-medium text-muted-foreground">Step {step}</span>
              <h3 className="text-xl font-semibold">{title}</h3>
              <p className="text-muted-foreground">{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y">
        <div className="mx-auto max-w-3xl space-y-8 px-6 py-20">
          <h2 className="text-3xl font-semibold">Frequently asked questions</h2>
          <div className="space-y-6">
            {[
              [
                "Can SparkPilot use my own content?",
                "Yes. Upload knowledge and the assistant retrieves relevant material for answers.",
              ],
              [
                "Can a human take over?",
                "Yes. Conversations can move from the assistant to your support team.",
              ],
              [
                "Is there a free tier?",
                "Demo use is available for evaluation. Data entered into the free AI tier is demo data only.",
              ],
            ].map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground">{answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="rounded-lg bg-primary px-8 py-12 text-primary-foreground">
          <h2 className="text-3xl font-semibold">Build faster customer support</h2>
          <p className="mt-3 max-w-xl opacity-90">
            Create an account and launch your first support assistant.
          </p>
          <Button asChild size="lg" variant="secondary" className="mt-6">
            <Link href="/register">Start free</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
