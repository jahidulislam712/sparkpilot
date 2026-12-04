import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let parseEnv: typeof import("./src/env").parseEnv;

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  ({ parseEnv } = await import("./src/env"));
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("parseEnv", () => {
  it("accepts valid environment values", () => {
    const env = parseEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      API_PORT: "4000",
      LOG_LEVEL: "debug",
      POSTGRES_PORT: "15432",
      TEST_DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      RATE_LIMIT_POINTS: "75",
      AUTH_RATE_LIMIT_POINTS: "10",
      LLM_PROVIDER: "fake",
      EMBEDDING_PROVIDER: "fake",
    });

    expect(env.NODE_ENV).toBe("test");
    expect(env.API_PORT).toBe(4000);
    expect(env.LOG_LEVEL).toBe("debug");
    expect(env.POSTGRES_PORT).toBe(15432);
    expect(env.TEST_DATABASE_URL).toBe("postgresql://test:test@localhost:5432/test");
    expect(env.RATE_LIMIT_POINTS).toBe(75);
    expect(env.RATE_LIMIT_DURATION_SECONDS).toBe(60);
    expect(env.AUTH_RATE_LIMIT_POINTS).toBe(10);
    expect(env.AUTH_RATE_LIMIT_DURATION_SECONDS).toBe(60);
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
});
