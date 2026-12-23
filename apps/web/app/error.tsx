"use client";

import { Button } from "../components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string; requestId?: string };
  reset: () => void;
}) {
  const requestId = error.requestId ?? error.digest;

  return (
    <main className="grid min-h-screen place-items-center px-6">
      <div className="max-w-md space-y-4 text-center">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        {requestId ? (
          <p className="text-sm text-muted-foreground">Request ID: {requestId}</p>
        ) : null}
        <Button type="button" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
