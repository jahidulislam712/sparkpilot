"use client";

import type {
  AdminOrganizationDetailResource,
  AdminOrganizationListResult,
  AdminOrganizationResource,
  AdminUserListResult,
  AdminUserResource,
  AdminAuditLogListResult,
  AdminJobListResult,
} from "@sparkpilot/shared";

import { apiFetch } from "./api-client";

function pageQuery(search: string | undefined, page: number): string {
  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (search?.trim()) {
    params.set("search", search.trim());
  }
  return `?${params.toString()}`;
}

export function fetchAdminOrganizations(search: string | undefined, page: number) {
  return apiFetch<AdminOrganizationListResult>(`/admin/orgs${pageQuery(search, page)}`);
}

export function fetchAdminOrganization(id: string) {
  return apiFetch<AdminOrganizationDetailResource>(`/admin/orgs/${encodeURIComponent(id)}`);
}

export function suspendAdminOrganization(id: string) {
  return apiFetch<AdminOrganizationResource>(`/admin/orgs/${encodeURIComponent(id)}/suspend`, {
    method: "POST",
  });
}

export function unsuspendAdminOrganization(id: string) {
  return apiFetch<AdminOrganizationResource>(`/admin/orgs/${encodeURIComponent(id)}/unsuspend`, {
    method: "POST",
  });
}

export function restoreAdminOrganization(id: string) {
  return apiFetch<AdminOrganizationResource>(`/admin/orgs/${encodeURIComponent(id)}/restore`, {
    method: "POST",
  });
}

export function fetchAdminUsers(search: string | undefined, page: number) {
  return apiFetch<AdminUserListResult>(`/admin/users${pageQuery(search, page)}`);
}

export function disableAdminUser(id: string) {
  return apiFetch<AdminUserResource>(`/admin/users/${encodeURIComponent(id)}/disable`, {
    method: "POST",
  });
}

export function enableAdminUser(id: string) {
  return apiFetch<AdminUserResource>(`/admin/users/${encodeURIComponent(id)}/enable`, {
    method: "POST",
  });
}

export function logoutAdminUser(id: string) {
  return apiFetch<void>(`/admin/users/${encodeURIComponent(id)}/logout`, { method: "POST" });
}

export function fetchAdminAuditLogs(search: string | undefined, page: number) {
  return apiFetch<AdminAuditLogListResult>(`/admin/audit-logs${pageQuery(search, page)}`);
}

export function fetchAdminJobs(search: string | undefined, page: number) {
  return apiFetch<AdminJobListResult>(`/admin/jobs${pageQuery(search, page)}`);
}
