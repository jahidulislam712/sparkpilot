import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms",
  description: "SparkPilot terms of use.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20">
      <h1 className="text-4xl font-semibold">Terms</h1>
      <div className="mt-8 space-y-6 text-muted-foreground">
        <p>Use SparkPilot lawfully and only for applications you are authorized to operate.</p>
        <p>Do not upload secrets or data you are not permitted to process.</p>
        <p>
          Demo and free-AI-tier access uses demo data only. Do not enter real customer,
          confidential, or regulated information into the demo tier.
        </p>
      </div>
    </main>
  );
}
