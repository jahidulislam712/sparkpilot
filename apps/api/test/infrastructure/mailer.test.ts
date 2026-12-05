import { describe, expect, it, vi } from "vitest";

import { createMailer } from "../../src/infrastructure/mailer";
import { verifyEmailMessage } from "../../src/modules/auth/verify-email.message";

describe("verifyEmailMessage", () => {
  it("renders a standard HTML email, escapes token content, and provides plain text", () => {
    const message = verifyEmailMessage({ token: `<script>alert("x&y")</script>'` });

    expect(message.subject).toBe("Verify your SparkPilot email");
    expect(message.html).toContain('<table role="presentation"');
    expect(message.html).toContain("<h1");
    expect(message.html).toContain("&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;&#39;");
    expect(message.html).not.toContain(`<script>alert("x&y")</script>'`);
    expect(message.text).toContain(`token: <script>alert("x&y")</script>'`);
    expect(message.text).toContain("This token expires in 24 hours.");
  });
});

describe("console mailer", () => {
  it("writes generic message content to the configured console sink", async () => {
    const writeConsoleEmail = vi.fn();
    const mailer = createMailer({ mode: "console" }, writeConsoleEmail);
    const message = {
      to: "ada@example.com",
      subject: "Verify your SparkPilot email",
      html: "<p>Verify</p>",
      text: "Verify",
    };

    await mailer.send(message);

    expect(writeConsoleEmail).toHaveBeenCalledExactlyOnceWith(message);
  });
});
