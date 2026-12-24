import { describe, expect, it, vi } from "vitest";

import {
  buildMailerConfig,
  createMailer,
  MailDeliveryError,
} from "../../src/infrastructure/mailer";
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

describe("Resend mailer", () => {
  it("posts the message with the configured sender and API key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const mailer = createMailer({
      mode: "resend",
      from: "SparkPilot <no-reply@example.test>",
      apiKey: "re_secret_key",
    });

    await mailer.send({
      to: "ada@example.com",
      subject: "Verify email",
      html: "<p>Verify</p>",
      text: "Verify",
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer re_secret_key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toMatchObject({
      to: "ada@example.com",
      subject: "Verify email",
      from: "SparkPilot <no-reply@example.test>",
    });
  });

  it.each([400, 429, 500, 503])("returns a safe delivery error for HTTP %i", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status })));
    const mailer = createMailer({
      mode: "resend",
      from: "no-reply@example.test",
      apiKey: "re_secret_key",
    });

    const error = await mailer
      .send({
        to: "ada@example.com",
        subject: "Verify email",
        html: "<p>secret body</p>",
        text: "secret body",
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(MailDeliveryError);
    expect(error).not.toBeInstanceOf(Response);
    expect(String(error)).not.toContain("re_secret_key");
    expect(String(error)).not.toContain("secret body");
  });

  it("returns a safe delivery error for network failures and timeouts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new DOMException("re_secret_key secret body", "TimeoutError")),
    );
    const mailer = createMailer({
      mode: "resend",
      from: "no-reply@example.test",
      apiKey: "re_secret_key",
    });

    const error = await mailer
      .send({
        to: "ada@example.com",
        subject: "Verify email",
        html: "<p>secret body</p>",
        text: "secret body",
      })
      .catch((caught: unknown) => caught);

    expect(error).toEqual(new MailDeliveryError("Email provider request failed"));
    expect(String(error)).not.toContain("re_secret_key");
    expect(String(error)).not.toContain("secret body");
  });
});

describe("buildMailerConfig", () => {
  it.each([
    ["console", { EMAIL_MODE: "console" }],
    [
      "smtp",
      {
        EMAIL_MODE: "smtp",
        SMTP_HOST: "smtp.example.test",
        SMTP_PORT: 2525,
        SMTP_SECURE: true,
        SMTP_USER: "user",
        SMTP_PASS: "pass",
        SMTP_FROM: "no-reply@example.test",
        MAILPIT_SMTP_PORT: 1025,
      },
    ],
    [
      "resend",
      {
        EMAIL_MODE: "resend",
        EMAIL_FROM: "SparkPilot <no-reply@example.test>",
        RESEND_API_KEY: "re_secret_key",
      },
    ],
  ])("builds %s mode", (_mode, overrides) => {
    expect(buildMailerConfig(overrides as never).mode).toBe(overrides.EMAIL_MODE);
  });
});
