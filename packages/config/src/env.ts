import { config as loadDotenv } from "dotenv";
import path from "node:path";
import { z } from "zod";

loadDotenv({
  path: path.resolve(process.cwd(), "../../.env"),
});

const requiredUrl = z.preprocess((value) => (value === "" ? undefined : value), z.url());
const optionalUrl = z.preprocess((value) => (value === "" ? undefined : value), z.url().optional());

const optionalPort = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.coerce.number().int().min(1).max(65535).optional(),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_HOST: z.string().default("127.0.0.1"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
    RATE_LIMIT_POINTS: z.coerce.number().int().positive().default(100),
    RATE_LIMIT_DURATION_SECONDS: z.coerce.number().int().positive().default(60),
    AUTH_RATE_LIMIT_POINTS: z.coerce.number().int().positive().default(10),
    AUTH_RATE_LIMIT_DURATION_SECONDS: z.coerce.number().int().positive().default(60),
    DATABASE_URL: requiredUrl,
    DIRECT_DATABASE_URL: optionalUrl,
    TEST_DATABASE_URL: optionalUrl,
    PLATFORM_ADMIN_EMAIL: z.email().optional(),
    SUPPORT_EMAIL: z.email().default("support@sparkpilot.local"),
    POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    CORS_ORIGINS: z.string().default("http://localhost:3000"),
    JWT_SECRET: z.string().min(32).optional(),
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
    REFRESH_TOKEN_COOKIE_NAME: z.string().default("sparkpilot_refresh"),
    REFRESH_TOKEN_COOKIE_PATH: z
      .string()
      .startsWith("/", "Cookie path must start with /")
      .default("/api/v1/auth"),
    EMAIL_MODE: z.enum(["smtp", "console", "resend"]).default("console"),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: optionalPort,
    SMTP_SECURE: z
      .preprocess(
        (value) => (value === "" ? undefined : value),
        z
          .enum(["true", "false"])
          .transform((value) => value === "true")
          .optional(),
      )
      .default(false),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.preprocess((value) => (value === "" ? undefined : value), z.string().optional()),
    EMAIL_FROM: z.preprocess((value) => (value === "" ? undefined : value), z.string().optional()),
    RESEND_API_KEY: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(1).optional(),
    ),
    MAILPIT_SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    MAILPIT_HTTP_PORT: z.coerce.number().int().min(1).max(65535).default(8025),
    LLM_PROVIDER: z
      .enum(["nvidia", "openrouter", "groq", "ollama", "gemini", "fake"])
      .default("fake"),
    LLM_AGENT_MODEL: z.string().optional(),
    LLM_CHAT_MODEL: z.string().optional(),
    LLM_BATCH_MODEL: z.string().optional(),
    EMBEDDING_PROVIDER: z.enum(["gemini", "ollama", "fake"]).default("fake"),
    NVIDIA_API_KEY: z.string().optional(),
    OPENROUTER_API_KEY: z.string().optional(),
    GROQ_API_KEY: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    OLLAMA_BASE_URL: optionalUrl,
    WORKER_MODE: z.enum(["inline", "separate"]).default("inline"),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    STRIPE_PRICE_ID: z.string().optional(),
    SENTRY_DSN: optionalUrl,
    WEB_APP_URL: z
      .url()
      .refine((value) => ["http:", "https:"].includes(new URL(value).protocol), {
        message: "Must use HTTP or HTTPS",
      })
      .default("http://localhost:3000"),
    NEXT_PUBLIC_API_URL: optionalUrl,
    API_ORIGIN: optionalUrl,
    NEXT_PUBLIC_WIDGET_URL: optionalUrl,
  })
  .superRefine((value, context) => {
    if (value.EMAIL_MODE === "resend") {
      if (!value.RESEND_API_KEY) {
        context.addIssue({
          code: "custom",
          path: ["RESEND_API_KEY"],
          message: "Required when EMAIL_MODE is resend",
        });
      }
      if (!(value.EMAIL_FROM ?? value.SMTP_FROM)) {
        context.addIssue({
          code: "custom",
          path: ["EMAIL_FROM"],
          message: "EMAIL_FROM or SMTP_FROM is required when EMAIL_MODE is resend",
        });
      }
    }
    if (value.NODE_ENV === "production") {
      if (!value.JWT_SECRET) {
        context.addIssue({
          code: "custom",
          path: ["JWT_SECRET"],
          message: "Required in production",
        });
      }
      if (value.EMAIL_MODE === "console") {
        context.addIssue({
          code: "custom",
          path: ["EMAIL_MODE"],
          message: "SMTP email mode is required in production",
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(input: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(input);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return result.data;
}

export const env = parseEnv(process.env);
