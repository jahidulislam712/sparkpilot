"use client";

import type { AuditLogResource, PagePaginatedResult } from "@sparkpilot/shared";

import { apiFetch } from "./api-client";

export interface OrganizationAuditFilters {
  action?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export function fetchOrganizationAuditLogs(
  organizationId: string,
  filters: OrganizationAuditFilters = {},
): Promise<PagePaginatedResult<AuditLogResource>> {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  params.set("page", String(filters.page ?? 1));
  params.set("limit", String(filters.limit ?? 20));

  return apiFetch<PagePaginatedResult<AuditLogResource>>(
    `/orgs/${encodeURIComponent(organizationId)}/audit-logs?${params.toString()}`,
  );
}
