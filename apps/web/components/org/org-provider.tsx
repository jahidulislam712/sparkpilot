"use client";

import {
  can,
  type MemberRole,
  type OrganizationMembershipResource,
  type Permission,
} from "@sparkpilot/shared";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";

import { fetchMyOrganizations } from "../../lib/org-api";
import { setLastUsedOrgId } from "../../lib/last-used-org";
import { findOrganization } from "../../lib/org-resolution";
import { queryKeys } from "../../lib/query-keys";

export type OrgStatus = "loading" | "ready" | "empty" | "error";

export interface OrgContextValue {
  status: OrgStatus;
  // Organization taken from the URL (/dashboard/[orgId]); null outside an organization route.
  orgId: string | null;
  organizations: readonly OrganizationMembershipResource[];
  organization: OrganizationMembershipResource | null;
  isUnknownOrganization: boolean;
  role: MemberRole | null;
  retry: () => void;
}

const OrgContext = createContext<OrgContextValue | null>(null);

export function OrgProvider({ children }: { children: ReactNode }) {
  const params = useParams<{ orgId?: string }>();
  const orgId = typeof params.orgId === "string" ? params.orgId : null;

  const query = useQuery({
    queryKey: queryKeys.memberships.mine(),
    queryFn: ({ signal }) => fetchMyOrganizations({ signal }),
    staleTime: 60_000,
  });
  const { refetch, isFetching, isFetchedAfterMount } = query;

  const organizations = useMemo(() => query.data?.data ?? [], [query.data]);
  const organization = orgId === null ? null : findOrganization(organizations, orgId);

  // An id missing from a cached list may belong to an organization joined moments ago, so it is
  // confirmed against a fresh list before it is treated as unknown.
  const unknownOrg = orgId !== null && query.data !== undefined && organization === null;
  const confirming = unknownOrg && !isFetchedAfterMount;

  useEffect(() => {
    if (confirming && !isFetching && !query.isError) {
      void refetch();
    }
  }, [confirming, isFetching, query.isError, refetch]);

  useEffect(() => {
    if (organization !== null && !query.isError) {
      setLastUsedOrgId(organization.id);
    }
  }, [organization, query.isError]);

  const isUnknownOrganization = unknownOrg && isFetchedAfterMount && !isFetching && !query.isError;

  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const status: OrgStatus = query.isError
    ? "error"
    : query.isPending || (orgId !== null && organization === null)
      ? "loading"
      : orgId === null && organizations.length === 0
        ? "empty"
        : "ready";

  const value = useMemo<OrgContextValue>(
    () => ({
      status,
      orgId,
      organizations,
      organization,
      isUnknownOrganization,
      role: organization?.role ?? null,
      retry,
    }),
    [status, orgId, organizations, organization, isUnknownOrganization, retry],
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg(): OrgContextValue {
  const value = useContext(OrgContext);
  if (!value) {
    throw new Error("useOrg must be used within an OrgProvider");
  }
  return value;
}

// UI hint only. The API enforces permissions on every request, so hiding an action never
// replaces a server check. Unknown role (loading, error, no organization) denies by default.
export function useCan(): (permission: Permission) => boolean {
  const { role } = useOrg();
  return useCallback((permission) => role !== null && can(role, permission), [role]);
}

export function Can({
  permission,
  fallback = null,
  children,
}: {
  permission: Permission;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const allowed = useCan()(permission);
  return <>{allowed ? children : fallback}</>;
}
