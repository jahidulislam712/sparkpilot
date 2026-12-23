"use client";

import type {
  CreateOrganizationInput,
  OrganizationMembershipResource,
  OrganizationResource,
} from "@sparkpilot/shared";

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

export function createOrganization(input: CreateOrganizationInput): Promise<OrganizationResource> {
  return apiFetch<OrganizationResource>("/orgs", {
    method: "POST",
    body: input,
  });
}
