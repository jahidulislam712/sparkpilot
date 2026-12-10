export interface AuthEmailContent {
  subject: string;
  html: string;
  text: string;
}

export interface AuthEmailTemplateInput {
  subject: string;
  heading: string;
  description: string;
  actionLabel: string;
  actionUrl: string;
  expiryMessage: string;
  footerMessage: string;
}

export type AuthEmailActionPath = "/verify-email" | "/reset-password";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function createAuthEmailActionUrl(
  webAppUrl: string,
  path: AuthEmailActionPath,
  token: string,
): string {
  const url = new URL(path, webAppUrl);
  url.hash = `token=${encodeURIComponent(token)}`;
  return url.toString();
}

export function createAuthEmailTemplate({
  subject,
  heading,
  description,
  actionLabel,
  actionUrl,
  expiryMessage,
  footerMessage,
}: AuthEmailTemplateInput): AuthEmailContent {
  const escapedHeading = escapeHtml(heading);
  const escapedDescription = escapeHtml(description);
  const escapedActionLabel = escapeHtml(actionLabel);
  const escapedActionUrl = escapeHtml(actionUrl);
  const escapedExpiryMessage = escapeHtml(expiryMessage);
  const escapedFooterMessage = escapeHtml(footerMessage);

  return {
    subject,
    html: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapedHeading}</title>
  </head>
  <body style="margin:0;background-color:#f3f4f6;color:#111827;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f4f6;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 24px;color:#2563eb;font-size:18px;font-weight:bold;">SparkPilot</p>
                <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;">${escapedHeading}</h1>
                <p style="margin:0 0 24px;color:#4b5563;font-size:16px;line-height:1.5;">${escapedDescription}</p>
                <p style="margin:0 0 24px;text-align:center;">
                  <a href="${escapedActionUrl}" style="display:inline-block;background-color:#2563eb;border-radius:6px;color:#ffffff;font-size:16px;font-weight:bold;padding:14px 24px;text-decoration:none;">${escapedActionLabel}</a>
                </p>
                <p style="margin:0 0 8px;color:#6b7280;font-size:14px;line-height:1.5;">If the button does not work, open this link:</p>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.5;overflow-wrap:anywhere;"><a href="${escapedActionUrl}" style="color:#2563eb;">${escapedActionUrl}</a></p>
                <p style="margin:0 0 16px;color:#4b5563;font-size:14px;line-height:1.5;">${escapedExpiryMessage}</p>
                <p style="margin:0;color:#6b7280;font-size:14px;line-height:1.5;">${escapedFooterMessage}</p>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0;color:#6b7280;font-size:12px;">SparkPilot account security</p>
        </td>
      </tr>
    </table>
  </body>
</html>`,
    text: `${heading}

${description}

${actionLabel}: ${actionUrl}

${expiryMessage}

${footerMessage}`,
  };
}
