"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { bindSessionExpiration, getQueryClient } from "../lib/query-client";
import { createSessionExpiredHandler } from "../lib/session-expiry";

export function QueryProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(getQueryClient);

  useEffect(
    () =>
      bindSessionExpiration(
        queryClient,
        createSessionExpiredHandler(router, () => window.location),
      ),
    [queryClient, router],
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
