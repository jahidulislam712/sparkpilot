"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";

import { bindSessionExpiration, getQueryClient } from "../lib/query-client";

export function QueryProvider({
  children,
  onSessionExpired,
}: {
  children: ReactNode;
  onSessionExpired?: () => void;
}) {
  const [queryClient] = useState(getQueryClient);

  useEffect(
    () => bindSessionExpiration(queryClient, onSessionExpired),
    [queryClient, onSessionExpired],
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
