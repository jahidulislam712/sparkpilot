export default function AdminLoading() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading admin">
      <div className="h-8 w-48 animate-pulse rounded-md bg-muted" />
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="h-12 animate-pulse rounded-md border bg-muted" />
      ))}
    </div>
  );
}
