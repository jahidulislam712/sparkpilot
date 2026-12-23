"use client";

import type {
  AcceptInvitationWithSignupInput,
  AcceptOrganizationInvitationInput,
  AcceptOrganizationInvitationResult,
  PendingOrganizationInvitationResource,
  PreviewOrganizationInvitationInput,
  PreviewOrganizationInvitationResult,
} from "@sparkpilot/shared";

import { apiFetch, setApiAccessToken } from "./api-client";

export interface InvitationSignupResult extends AcceptOrganizationInvitationResult {
  user: { id: string; email: string; name: string };
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export function previewOrganizationInvitation(
  input: PreviewOrganizationInvitationInput,
): Promise<PreviewOrganizationInvitationResult> {
  return apiFetch<PreviewOrganizationInvitationResult>("/orgs/invitations/preview", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
  });
}

export function acceptOrganizationInvitation(
  input: AcceptOrganizationInvitationInput,
): Promise<AcceptOrganizationInvitationResult> {
  return apiFetch<AcceptOrganizationInvitationResult>("/orgs/invitations/accept", {
    method: "POST",
    body: input,
  });
}

export async function acceptOrganizationInvitationWithSignup(
  input: AcceptInvitationWithSignupInput,
): Promise<InvitationSignupResult> {
  const result = await apiFetch<InvitationSignupResult>("/orgs/invitations/accept-with-signup", {
    method: "POST",
    body: input,
    skipAuthRefresh: true,
  });
  setApiAccessToken(result.accessToken);
  return result;
}

export function fetchMyInvitations(init?: {
  signal?: AbortSignal;
  organizationId?: string;
}): Promise<{ data: PendingOrganizationInvitationResource[]; meta: { total: number } }> {
  return apiFetch<{ data: PendingOrganizationInvitationResource[]; meta: { total: number } }>(
    "/orgs/invitations/mine",
    {
      method: "GET",
      ...(init?.signal ? { signal: init.signal } : {}),
    },
  ).then((result) => {
    if (init?.organizationId === undefined) {
      return result;
    }
    const data = result.data.filter(
      (invitation) => invitation.organizationId === init.organizationId,
    );
    return { data, meta: { total: data.length } };
  });
}

export function acceptMyInvitation(
  invitationId: string,
): Promise<AcceptOrganizationInvitationResult> {
  return apiFetch(`/orgs/invitations/${encodeURIComponent(invitationId)}/accept`, {
    method: "POST",
  });
}
