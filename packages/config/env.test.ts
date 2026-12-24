import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let parseEnv: typeof import("./src/env").parseEnv;

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("EMAIL_MODE", "console");
  ({ parseEnv } = await import("./src/env"));
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("parseEnv", () => {
  it("defaults trust proxy hops to zero and rejects negative values", () => {
    expect(
      parseEnv({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      }).TRUST_PROXY_HOPS,
    ).toBe(0);

    expect(() =>
      parseEnv({
        DATABASE_URL: "postgresql://test:test@localhost:5432/test",
        TRUST_PROXY_HOPS: "-1",
      }),
    ).toThrow("Invalid environment configuration");
  });

  it("accepts valid environment values", () => {
    const env = parseEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      API_PORT: "4000",
      TRUST_PROXY_HOPS: "2",
      LOG_LEVEL: "debug",
      POSTGRES_PORT: "15432",
      SMTP_PORT: "1025",
      SMTP_SECURE: "false",
      TEST_DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      RATE_LIMIT_POINTS: "75",
      AUTH_RATE_LIMIT_POINTS: "10",
      LLM_PROVIDER: "fake",
      EMBEDDING_PROVIDER: "fake",
    });

    expect(env.NODE_ENV).toBe("test");
    expect(env.API_PORT).toBe(4000);
    expect(env.TRUST_PROXY_HOPS).toBe(2);
    expect(env.LOG_LEVEL).toBe("debug");
    expect(env.POSTGRES_PORT).toBe(15432);
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.SMTP_SECURE).toBe(false);
    expect(env.WEB_APP_URL).toBe("http://localhost:3000");
    expect(env.TEST_DATABASE_URL).toBe("postgresql://test:test@localhost:5432/test");
    expect(env.RATE_LIMIT_POINTS).toBe(75);
    expect(env.RATE_LIMIT_DURATION_SECONDS).toBe(60);
    expect(env.AUTH_RATE_LIMIT_POINTS).toBe(10);
    expect(env.AUTH_RATE_LIMIT_DURATION_SECONDS).toBe(60);
    expect(env.REFRESH_TOKEN_COOKIE_PATH).toBe("/api/v1/auth");
  });

  it("rejects invalid environment values", () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: "postgresql://test:test@localhost:5432/test",
        NODE_ENV: "invalid",
        API_PORT: "not-a-port",
      }),
    ).toThrow("Invalid environment configuration");
  });

  it("rejects a frontend URL that does not use HTTP or HTTPS", () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: "postgresql://test:test@localhost:5432/test",
        WEB_APP_URL: "ftp://app.example.test",
      }),
    ).toThrow("Invalid environment configuration");
  });

  it("requires database URL in every environment", () => {
    expect(() => parseEnv({ NODE_ENV: "test" })).toThrow("Invalid environment configuration");
  });

  it("requires secrets in production", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      }),
    ).toThrow("Invalid environment configuration");
  });

  it("rejects console email delivery in production", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://test:test@localhost:5432/test",
        JWT_SECRET: "a-production-secret-with-at-least-32-characters",
        EMAIL_MODE: "console",
      }),
    ).toThrow("EMAIL_MODE: SMTP email mode is required in production");
  });

  it("accepts SMTP settings for the production API smoke test", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://sparkpilot:sparkpilot@localhost:5432/sparkpilot",
      JWT_SECRET: "local-smoke-only-secret-with-at-least-32-chars",
      EMAIL_MODE: "smtp",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "1025",
      SMTP_SECURE: "false",
      SMTP_FROM: "no-reply@sparkpilot.local",
    });

    expect(env.EMAIL_MODE).toBe("smtp");
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.SMTP_SECURE).toBe(false);
  });

  it("requires a sender and API key for Resend email mode", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://sparkpilot:sparkpilot@localhost:5432/sparkpilot",
        JWT_SECRET: "local-smoke-only-secret-with-at-least-32-chars",
        EMAIL_MODE: "resend",
      }),
    ).toThrow("RESEND_API_KEY");

    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://sparkpilot:sparkpilot@localhost:5432/sparkpilot",
        JWT_SECRET: "local-smoke-only-secret-with-at-least-32-chars",
        EMAIL_MODE: "resend",
        RESEND_API_KEY: "re_secret_key",
      }),
    ).toThrow("EMAIL_FROM");
  });

  it("accepts Resend with EMAIL_FROM or SMTP_FROM", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://sparkpilot:sparkpilot@localhost:5432/sparkpilot",
      JWT_SECRET: "local-smoke-only-secret-with-at-least-32-chars",
      EMAIL_MODE: "resend",
      EMAIL_FROM: "no-reply@example.test",
      RESEND_API_KEY: "re_secret_key",
    });

    expect(env.EMAIL_MODE).toBe("resend");
    expect(env.RESEND_API_KEY).toBe("re_secret_key");
  });
});
