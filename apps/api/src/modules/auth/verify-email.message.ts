import {
  createAuthEmailActionUrl,
  createAuthEmailTemplate,
  type AuthEmailContent,
} from "./auth-email-template.js";

export interface VerifyEmailMessage {
  token: string;
  webAppUrl: string;
}

export function verifyEmailMessage({ token, webAppUrl }: VerifyEmailMessage): AuthEmailContent {
  return createAuthEmailTemplate({
    subject: "Verify your SparkPilot email",
    heading: "Verify your email address",
    description: "Confirm your email address to secure your SparkPilot account.",
    actionLabel: "Verify email address",
    actionUrl: createAuthEmailActionUrl(webAppUrl, "/verify-email", token),
    expiryMessage: "This link expires in 24 hours.",
    footerMessage: "If you did not create a SparkPilot account, you can ignore this email.",
  });
}
