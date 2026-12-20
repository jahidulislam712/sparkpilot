"use client";

import type { AuthProfile } from "@sparkpilot/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { clearLastUsedOrgId } from "./last-used-org";
import { endApiSession } from "./api-client";
import { fetchProfile, logoutAccount } from "./auth-api";
import { queryKeys } from "./query-keys";

export type SessionStatus = "loading" | "authenticated" | "unauthenticated";

export interface UseSessionResult {
  user: AuthProfile | null;
  status: SessionStatus;
  signOut: () => void;
  isSigningOut: boolean;
}

// An expired session (refresh rejected with 401/403) is handled globally by the session-expired
// handler in QueryProvider, so this hook only reports state.
export function useSession(): UseSessionResult {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [signedOut, setSignedOut] = useState(false);

  const profile = useQuery({
    queryKey: queryKeys.auth.profile(),
    queryFn: ({ signal }) => fetchProfile({ signal }),
    staleTime: 5 * 60_000,
    // Clearing the cache while this hook is still mounted must not refetch the profile.
    enabled: !signedOut,
  });

  const logout = useMutation({
    mutationFn: logoutAccount,
    onSettled: () => {
      setSignedOut(true);
      endApiSession();
      clearLastUsedOrgId();
      router.replace("/login");
      queryClient.clear();
    },
  });

  const user = profile.data ?? null;
  const status: SessionStatus = signedOut
    ? "unauthenticated"
    : profile.isPending
      ? "loading"
      : user
        ? "authenticated"
        : "unauthenticated";

  return {
    user,
    status,
    signOut: () => logout.mutate(),
    isSigningOut: logout.isPending,
  };
}
