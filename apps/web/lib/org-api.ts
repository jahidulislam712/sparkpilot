"use client";

import type { OrganizationMembershipResource } from "@sparkpilot/shared";

import { apiFetch } from "./api-client";

export interface OrganizationListResponse {
  data: OrganizationMembershipResource[];
  meta: { total: number };
}

export function fetchMyOrganizations(init?: {
  signal?: AbortSignal;
}): Promise<OrganizationListResponse> {
  return apiFetch<OrganizationListResponse>("/orgs", init?.signal ? { signal: init.signal } : {});
}
