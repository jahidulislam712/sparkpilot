import { describe, expect, it, vi } from "vitest";

import { createMailer } from "../../src/infrastructure/mailer";
import { passwordResetMessage } from "../../src/modules/auth/password-reset.message";
import { verifyEmailMessage } from "../../src/modules/auth/verify-email.message";

describe("passwordResetMessage", () => {
  it("renders the shared HTML email with a reset action link", () => {
    const token = `<script>alert("x&y")</script>'`;
    const message = passwordResetMessage({
      token,
      webAppUrl: "https://app.example.test",
    });
    const actionUrl = new URL(message.html.match(/href="([^"]+)"/)?.[1] ?? "");

    expect(message.subject).toBe("Reset your SparkPilot password");
    expect(message.html).toContain('<table role="presentation"');
    expect(message.html).not.toContain(`<script>alert("x&y")</script>'`);
    expect(actionUrl.pathname).toBe("/reset-password");
    expect(decodeURIComponent(actionUrl.hash.replace(/^#token=/, "").replace(/&#39;/g, "'"))).toBe(
      token,
    );
    expect(message.html).toContain(">Reset password</a>");
    expect(message.text).toContain("This link expires in 1 hour.");
  });
});

describe("verifyEmailMessage", () => {
  it("renders the shared HTML email with a verification action link", () => {
    const token = `<script>alert("x&y")</script>'`;
    const message = verifyEmailMessage({
      token,
      webAppUrl: "https://app.example.test",
    });
    const actionUrl = new URL(message.html.match(/href="([^"]+)"/)?.[1] ?? "");

    expect(message.subject).toBe("Verify your SparkPilot email");
    expect(message.html).toContain('<table role="presentation"');
    expect(message.html).toContain("<h1");
    expect(message.html).not.toContain(`<script>alert("x&y")</script>'`);
    expect(actionUrl.pathname).toBe("/verify-email");
    expect(decodeURIComponent(actionUrl.hash.replace(/^#token=/, "").replace(/&#39;/g, "'"))).toBe(
      token,
    );
    expect(message.html).toContain(">Verify email address</a>");
    expect(message.text).toContain("This link expires in 24 hours.");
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
