import { describe, expect, it } from "vitest";

import { createBotSchema, updateBotSchema } from "../src/bot.schema.js";

describe("bot schemas", () => {
  it("creates a bot with defaults", () => {
    expect(createBotSchema.parse({ name: "Support" })).toMatchObject({
      name: "Support",
      allowedDomains: [],
      systemPrompt: "",
      welcomeMessage: "Hi! How can I help?",
      theme: {},
      enabledTools: [],
      isActive: true,
      handoffEnabled: true,
    });
  });

  it("accepts bare hostnames and normalizes them", () => {
    expect(
      createBotSchema.parse({
        name: "Support",
        allowedDomains: ["Example.COM", "support.example.com"],
      }).allowedDomains,
    ).toEqual(["example.com", "support.example.com"]);
  });

  it("rejects URLs, wildcards, ports, and paths", () => {
    for (const domain of [
      "https://example.com",
      "*.example.com",
      "example.com:3000",
      "example.com/support",
      "-example.com",
    ]) {
      expect(createBotSchema.safeParse({ name: "Support", allowedDomains: [domain] }).success).toBe(
        false,
      );
    }
  });

  it("requires at least one update field", () => {
    expect(updateBotSchema.safeParse({}).success).toBe(false);
  });
});
