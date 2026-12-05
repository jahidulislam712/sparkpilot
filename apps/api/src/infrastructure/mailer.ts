import nodemailer from "nodemailer";
import pino from "pino";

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
    };

type ConsoleEmailWriter = (message: MailMessage) => void;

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

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user && config.pass ? { user: config.user, pass: config.pass } : undefined,
  });

  return {
    async send(message) {
      await transporter.sendMail({ ...message, from: config.from });
    },
  };
}
