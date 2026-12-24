import nodemailer from "nodemailer";
import pino from "pino";
import type { Env } from "@sparkpilot/config/env";

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export type MailerConfig =
  | { mode: "console" }
  | {
      mode: "smtp";
      host: string;
      port: number;
      secure: boolean;
      from: string;
      user?: string;
      pass?: string;
    }
  | { mode: "resend"; from: string; apiKey: string };

export class MailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MailDeliveryError";
  }
}

type ConsoleEmailWriter = (message: MailMessage) => void;

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 10_000;

export function createMailer(
  config: MailerConfig,
  writeConsoleEmail: ConsoleEmailWriter = (message) => {
    pino({ name: "sparkpilot-mailer" }).info({ ...message }, "Email delivery");
  },
): Mailer {
  if (config.mode === "console") {
    return {
      async send(message) {
        writeConsoleEmail(message);
      },
    };
  }

  if (config.mode === "resend") {
    return {
      async send(message) {
        let response: Response;
        try {
          response = await fetch(RESEND_ENDPOINT, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${config.apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ ...message, from: config.from }),
            signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
          });
        } catch {
          // Network failure or timeout. Never include the key or the message in the error.
          throw new MailDeliveryError("Email provider request failed");
        }

        if (!response.ok) {
          throw new MailDeliveryError(`Email provider responded with ${response.status}`);
        }
      },
    };
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user && config.pass ? { user: config.user, pass: config.pass } : undefined,
  });

  return {
    async send(message) {
      try {
        await transporter.sendMail({ ...message, from: config.from });
      } catch {
        throw new MailDeliveryError("Email provider request failed");
      }
    },
  };
}

export function buildMailerConfig(config: Env): MailerConfig {
  switch (config.EMAIL_MODE) {
    case "console":
      return { mode: "console" };
    case "smtp":
      return {
        mode: "smtp",
        host: config.SMTP_HOST ?? "127.0.0.1",
        port: config.SMTP_PORT ?? config.MAILPIT_SMTP_PORT,
        secure: config.SMTP_SECURE,
        from: config.SMTP_FROM ?? "no-reply@sparkpilot.local",
        ...(config.SMTP_USER && config.SMTP_PASS
          ? { user: config.SMTP_USER, pass: config.SMTP_PASS }
          : {}),
      };
    case "resend": {
      const from = config.EMAIL_FROM ?? config.SMTP_FROM;
      if (!config.RESEND_API_KEY || !from) {
        throw new Error("Invalid Resend mail configuration");
      }
      return { mode: "resend", from, apiKey: config.RESEND_API_KEY };
    }
  }
}
