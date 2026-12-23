import { describe, expect, it } from "vitest";

import { organizationInvitationMessage } from "../../../src/modules/organization/organization-invitation.message.js";

describe("organization invitation email", () => {
  it("uses the shared email template and escapes organization details", () => {
    const message = organizationInvitationMessage({
      token: "secret-token",
      webAppUrl: "https://app.example.test",
      organizationName: '<Support & "Care">',
      role: "AGENT",
    });

    expect(message.subject).toBe("Invitation to join an organization on SparkPilot");
    expect(message.html).toContain("&lt;Support &amp; &quot;Care&quot;&gt;");
    expect(message.html).toContain(
      'href="https://app.example.test/invitations/accept#token=secret-token"',
    );
    expect(message.text).toContain(
      "Accept invitation: https://app.example.test/invitations/accept#token=secret-token",
    );
    expect(message.html).not.toContain("<Support");
  });
});
