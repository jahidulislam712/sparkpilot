"use client";

import type {
  CreateOrganizationInput,
  DeletedOrganizationListResult,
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

export function fetchOrganization(orgId: string): Promise<OrganizationResource> {
  return apiFetch<OrganizationResource>(`/orgs/${encodeURIComponent(orgId)}`);
}

export function createOrganization(input: CreateOrganizationInput): Promise<OrganizationResource> {
  return apiFetch<OrganizationResource>("/orgs", {
    method: "POST",
    body: input,
  });
}

export function leaveOrganization(orgId: string): Promise<void> {
  return apiFetch<void>(`/orgs/${encodeURIComponent(orgId)}/leave`, {
    method: "POST",
  });
}

export function fetchDeletedOrganizations(init?: {
  signal?: AbortSignal;
}): Promise<DeletedOrganizationListResult> {
  return apiFetch<DeletedOrganizationListResult>(
    "/orgs/deleted/mine",
    init?.signal ? { signal: init.signal } : {},
  );
}

export function restoreOrganization(orgId: string): Promise<OrganizationResource> {
  return apiFetch<OrganizationResource>(`/orgs/${encodeURIComponent(orgId)}/restore`, {
    method: "POST",
  });
}

export function updateOrganization(
  orgId: string,
  input: { name: string },
): Promise<OrganizationResource> {
  return apiFetch<OrganizationResource>(`/orgs/${encodeURIComponent(orgId)}`, {
    method: "PATCH",
    body: input,
  });
}

export function deleteOrganization(orgId: string): Promise<void> {
  return apiFetch<void>(`/orgs/${encodeURIComponent(orgId)}`, {
    method: "DELETE",
  });
}
