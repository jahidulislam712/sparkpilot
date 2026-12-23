import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  description: "SparkPilot privacy notice.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20">
      <h1 className="text-4xl font-semibold">Privacy</h1>
      <div className="mt-8 space-y-6 text-muted-foreground">
        <p>SparkPilot accounts and organizations process profile, membership, and support data.</p>
        <p>
          Demo and free-AI-tier access is for demonstration only. Content submitted there is demo
          data and must not include real customer, confidential, or regulated information.
        </p>
        <p>
          Authentication sessions use secure HTTP-only refresh cookies and a separate UI marker.
        </p>
      </div>
    </main>
  );
}
