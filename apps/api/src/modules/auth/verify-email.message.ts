export interface VerifyEmailMessage {
  token: string;
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function verifyEmailMessage({ token }: VerifyEmailMessage): EmailContent {
  const escapedToken = escapeHtml(token);

  return {
    subject: "Verify your SparkPilot email",
    html: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Verify your SparkPilot email</title>
  </head>
  <body style="margin:0;background-color:#f3f4f6;color:#111827;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f4f6;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 24px;color:#2563eb;font-size:18px;font-weight:bold;">SparkPilot</p>
                <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;">Verify your email address</h1>
                <p style="margin:0 0 24px;color:#4b5563;font-size:16px;line-height:1.5;">Enter this verification token to confirm your email address:</p>
                <p style="margin:0 0 24px;padding:16px;background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;font-family:monospace;font-size:16px;overflow-wrap:anywhere;">${escapedToken}</p>
                <p style="margin:0 0 16px;color:#4b5563;font-size:14px;line-height:1.5;">This token expires in 24 hours.</p>
                <p style="margin:0;color:#6b7280;font-size:14px;line-height:1.5;">If you did not create a SparkPilot account, you can ignore this email.</p>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0;color:#6b7280;font-size:12px;">SparkPilot account security</p>
        </td>
      </tr>
    </table>
  </body>
</html>`,
    text: `Verify your email address by entering this token: ${token}

This token expires in 24 hours. If you did not create a SparkPilot account, you can ignore this email.`,
  };
}
