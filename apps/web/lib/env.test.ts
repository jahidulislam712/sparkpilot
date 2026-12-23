import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("web environment", () => {
  it("uses the default support email without API configuration in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("JWT_SECRET", undefined);
    vi.stubEnv("SUPPORT_EMAIL", undefined);

    const { env } = await import("./env");

    expect(env.SUPPORT_EMAIL).toBe("support@sparkpilot.local");
  });

  it("accepts a configured support email", async () => {
    vi.stubEnv("SUPPORT_EMAIL", "help@example.com");

    const { env } = await import("./env");

    expect(env.SUPPORT_EMAIL).toBe("help@example.com");
  });

  it("rejects an invalid support email", async () => {
    vi.stubEnv("SUPPORT_EMAIL", "invalid");

    await expect(import("./env")).rejects.toThrow("SUPPORT_EMAIL:");
  });
});
