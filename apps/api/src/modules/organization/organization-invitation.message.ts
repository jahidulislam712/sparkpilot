import { createAuthEmailTemplate, type AuthEmailContent } from "../auth/auth-email-template.js";

export interface OrganizationInvitationMessage {
  token: string;
  webAppUrl: string;
  organizationName: string;
  role: string;
}

export function organizationInvitationMessage({
  token,
  webAppUrl,
  organizationName,
  role,
}: OrganizationInvitationMessage): AuthEmailContent {
  const actionUrl = new URL("/invitations/accept", webAppUrl);
  actionUrl.hash = new URLSearchParams({ token }).toString();

  return createAuthEmailTemplate({
    subject: "Invitation to join an organization on SparkPilot",
    heading: "You are invited to SparkPilot",
    description: `You have been invited to join ${organizationName} as a ${role}.`,
    actionLabel: "Accept invitation",
    actionUrl: actionUrl.toString(),
    expiryMessage: "This link expires in 7 days.",
    footerMessage: "If you were not expecting this invitation, you can ignore this email.",
  });
}
