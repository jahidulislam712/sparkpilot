export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Overview</h1>
        <p className="text-sm text-muted-foreground">Workspace dashboard shell</p>
      </div>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {["Bots", "Conversations", "Knowledge", "Team"].map((label) => (
          <div key={label} className="rounded-xl border bg-card p-5 text-card-foreground shadow-sm">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-semibold">--</p>
          </div>
        ))}
      </section>
    </div>
  );
}
