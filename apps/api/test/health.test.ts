import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";

describe("GET /health/live", () => {
  it("returns a healthy status", async () => {
    const response = await request(createApp()).get("/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("adds security headers and a request id", async () => {
    const response = await request(createApp()).get("/health/live");

    expect(response.headers["x-request-id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["content-security-policy"]).toBeDefined();
  });

  it("preserves a valid X-Request-Id header", async () => {
    const response = await request(createApp())
      .get("/health/live")
      .set("X-Request-Id", "known-request-id");

    expect(response.headers["x-request-id"]).toBe("known-request-id");
  });

  it("allows configured CORS origins", async () => {
    const response = await request(createApp({ CORS_ORIGINS: "https://app.example.com" }))
      .get("/health/live")
      .set("Origin", "https://app.example.com");

    expect(response.headers["access-control-allow-origin"]).toBe("https://app.example.com");
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("rejects CORS origins outside the allowlist", async () => {
    const response = await request(createApp({ CORS_ORIGINS: "https://app.example.com" }))
      .get("/health/live")
      .set("Origin", "https://attacker.example.com");

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("parses cookies", async () => {
    const app = createApp();
    app.get("/test/cookies", (request, response) => {
      response.status(200).json({ cookie: request.cookies.session });
    });

    const response = await request(app).get("/test/cookies").set("Cookie", "session=test-value");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ cookie: "test-value" });
  });

  it("limits JSON request bodies", async () => {
    const app = createApp();
    app.post("/test/json", (_request, response) => {
      response.status(204).end();
    });

    const response = await request(app)
      .post("/test/json")
      .set("Content-Type", "application/json")
      .send({ data: "x".repeat(1024 * 1024) });

    expect(response.status).toBe(413);
  });
});
