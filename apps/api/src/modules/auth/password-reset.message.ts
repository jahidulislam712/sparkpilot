import {
  createAuthEmailActionUrl,
  createAuthEmailTemplate,
  type AuthEmailContent,
} from "./auth-email-template.js";

export interface PasswordResetMessage {
  token: string;
  webAppUrl: string;
}

export function passwordResetMessage({ token, webAppUrl }: PasswordResetMessage): AuthEmailContent {
  return createAuthEmailTemplate({
    subject: "Reset your SparkPilot password",
    heading: "Reset your password",
    description: "Use the button below to choose a new password for your SparkPilot account.",
    actionLabel: "Reset password",
    actionUrl: createAuthEmailActionUrl(webAppUrl, "/reset-password", token),
    expiryMessage: "This link expires in 1 hour.",
    footerMessage: "If you did not request a password reset, you can ignore this email.",
  });
}
