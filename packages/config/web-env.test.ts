import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("dotenv", () => ({ config: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("web environment", () => {
  it("uses the default support email without API configuration in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("JWT_SECRET", undefined);
    vi.stubEnv("SUPPORT_EMAIL", undefined);

    const { getWebEnv } = await import("./src/web-env.js");

    expect(getWebEnv().SUPPORT_EMAIL).toBe("support@sparkpilot.local");
  });

  it("accepts a configured support email and rejects an invalid one", async () => {
    const { getWebEnv } = await import("./src/web-env.js");

    vi.stubEnv("SUPPORT_EMAIL", "help@example.com");
    expect(getWebEnv().SUPPORT_EMAIL).toBe("help@example.com");

    vi.stubEnv("SUPPORT_EMAIL", "invalid");
    expect(() => getWebEnv()).toThrow("SUPPORT_EMAIL:");
  });
});
