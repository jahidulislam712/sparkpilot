"use client";

import type {
  ChangeOrganizationMemberRoleInput,
  CreateOrganizationInvitationInput,
  OrganizationInvitationResource,
  OrganizationMemberListResource,
  OrganizationMemberResource,
} from "@sparkpilot/shared";

import { apiFetch } from "./api-client";

export interface MemberListResponse {
  data: OrganizationMemberListResource[];
  meta: { total: number };
}

export interface InvitationListResponse {
  data: OrganizationInvitationResource[];
  meta: { total: number };
}

export function fetchOrganizationMembers(organizationId: string): Promise<MemberListResponse> {
  return apiFetch<MemberListResponse>(`/orgs/${organizationId}/members`);
}

export function changeOrganizationMemberRole(
  organizationId: string,
  memberId: string,
  input: ChangeOrganizationMemberRoleInput,
): Promise<OrganizationMemberResource> {
  return apiFetch<OrganizationMemberResource>(`/orgs/${organizationId}/members/${memberId}`, {
    method: "PATCH",
    body: input,
  });
}

export function removeOrganizationMember(organizationId: string, memberId: string): Promise<void> {
  return apiFetch<void>(`/orgs/${organizationId}/members/${memberId}`, {
    method: "DELETE",
  });
}

export function fetchOrganizationInvitations(
  organizationId: string,
): Promise<InvitationListResponse> {
  return apiFetch<InvitationListResponse>(`/orgs/${organizationId}/invitations`);
}

export function createOrganizationInvitation(
  organizationId: string,
  input: CreateOrganizationInvitationInput,
): Promise<OrganizationInvitationResource> {
  return apiFetch<OrganizationInvitationResource>(`/orgs/${organizationId}/invitations`, {
    method: "POST",
    body: input,
  });
}

export function revokeOrganizationInvitation(
  organizationId: string,
  invitationId: string,
): Promise<OrganizationInvitationResource> {
  return apiFetch<OrganizationInvitationResource>(
    `/orgs/${organizationId}/invitations/${invitationId}`,
    { method: "DELETE" },
  );
}
