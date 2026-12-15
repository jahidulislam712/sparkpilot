"use client";

import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError, registerSessionExpiredHandler } from "./api-client";

const genericServerErrorMessage = "Something went wrong. Please try again.";

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status >= 500) {
    return genericServerErrorMessage;
  }
  return error instanceof Error ? error.message : "An unexpected error occurred";
}

function toastError(error: unknown): void {
  if (error instanceof ApiError && error.status === 401) {
    return;
  }
  if (error instanceof ApiError) {
    if (error.status >= 500) {
      toast.error(getErrorMessage(error));
      return;
    }
    toast.error(getErrorMessage(error), { description: error.code });
    return;
  }
  toast.error(getErrorMessage(error));
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.state.data !== undefined) {
          toastError(error);
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (mutation.meta?.silent === true) {
          return;
        }
        toastError(error);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (failureCount, error) => {
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
            return false;
          }
          return failureCount < 1;
        },
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient(): QueryClient {
  if (typeof window === "undefined") {
    return createQueryClient();
  }
  browserQueryClient ??= createQueryClient();
  return browserQueryClient;
}

export function bindSessionExpiration(
  queryClient: QueryClient,
  onSessionExpired?: () => void,
): () => void {
  return registerSessionExpiredHandler(() => {
    queryClient.clear();
    onSessionExpired?.();
  });
}
