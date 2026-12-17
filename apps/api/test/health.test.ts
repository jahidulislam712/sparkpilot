import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createDatabaseClient } from "@sparkpilot/db";

import { AppError } from "../src/errors/AppError";
import { createApp } from "../src/app";
import { validate } from "../src/middleware/validate";
import type { AuthService } from "../src/modules/auth/auth.service";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);

afterAll(() => database.close());

describe("GET /health/live", () => {
  it("returns a healthy status", async () => {
    const response = await request(createApp()).get("/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  describe("GET /health/ready", () => {
    it("returns 200 when the database is reachable", async () => {
      const databaseCheck = vi.fn(async () => undefined);
      const app = createApp({}, undefined, { database, databaseCheck });

      const response = await request(app).get("/health/ready");

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: "ok", database: "ready" });
      expect(databaseCheck).toHaveBeenCalledWith(database);
    });

    it("returns 503 when the database is unavailable", async () => {
      const app = createApp({}, undefined, {
        database,
        databaseCheck: async () => {
          throw new Error("connection refused");
        },
      });

      const response = await request(app).get("/health/ready");

      expect(response.status).toBe(503);
      expect(response.headers["content-type"]).toMatch(/^application\/problem\+json/);
      expect(response.body).toMatchObject({
        type: "about:blank",
        title: "Service Unavailable",
        status: 503,
        detail: "Database is unavailable",
        code: "DATABASE_UNAVAILABLE",
        requestId: response.headers["x-request-id"],
        details: null,
      });
    });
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
    const app = createApp({}, (configuredApp) => {
      configuredApp.get("/test/cookies", (request, response) => {
        response.status(200).json({ cookie: request.cookies.session });
      });
    });

    const response = await request(app).get("/test/cookies").set("Cookie", "session=test-value");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ cookie: "test-value" });
  });

  it("limits JSON request bodies", async () => {
    const app = createApp({}, (configuredApp) => {
      configuredApp.post("/test/json", (_request, response) => {
        response.status(204).end();
      });
    });

    const response = await request(app)
      .post("/test/json")
      .set("Content-Type", "application/json")
      .send({ data: "x".repeat(1024 * 1024) });

    expect(response.status).toBe(413);
  });
});

describe("P3-02 errors and validation", () => {
  it("returns field errors for invalid request bodies", async () => {
    const app = createApp({}, (configuredApp) => {
      configuredApp.post(
        "/test/validation",
        validate({
          body: z.object({
            email: z.email(),
            age: z.number().int().positive(),
          }),
        }),
        (request, response) => {
          response.status(200).json(request.validated);
        },
      );
    });

    const response = await request(app)
      .post("/test/validation")
      .send({ email: "invalid", age: -1 });

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toMatch(/^application\/problem\+json/);
    expect(response.body).toMatchObject({
      type: "about:blank",
      title: "Bad Request",
      status: 400,
      detail: "Request validation failed",
      code: "VALIDATION_ERROR",
      requestId: response.headers["x-request-id"],
      details: [
        { field: "email", message: expect.any(String) },
        { field: "age", message: expect.any(String) },
      ],
    });
  });

  describe("P3-04 rate limiting", () => {
    it("limits requests globally using configured limits", async () => {
      const app = createApp({
        RATE_LIMIT_POINTS: 2,
        RATE_LIMIT_DURATION_SECONDS: 60,
      });

      await request(app).get("/health/live").expect(200);
      await request(app).get("/health/live").expect(200);

      const response = await request(app).get("/health/live");

      expect(response.status).toBe(429);
      expect(response.body.code).toBe("RATE_LIMIT_EXCEEDED");
      expect(response.headers["retry-after"]).toBeDefined();
      expect(response.headers["content-type"]).toMatch(/^application\/problem\+json/);
    });

    it("returns 429 on the 11th auth attempt within one minute", async () => {
      const authService = {
        register: vi.fn(),
        login: vi.fn(async () => {
          throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
        }),
        refresh: vi.fn(),
        logout: vi.fn(),
        logoutAll: vi.fn(),
        verifyEmail: vi.fn(),
        forgotPassword: vi.fn(),
        resetPassword: vi.fn(),
      } satisfies AuthService;
      const app = createApp(
        {
          AUTH_RATE_LIMIT_POINTS: 10,
          AUTH_RATE_LIMIT_DURATION_SECONDS: 60,
        },
        undefined,
        { services: { auth: authService } },
      );

      for (let attempt = 0; attempt < 10; attempt += 1) {
        await request(app)
          .post("/api/v1/auth/login")
          .send({ email: "ada@example.com", password: "correct horse battery" })
          .expect(401);
      }

      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "ada@example.com", password: "correct horse battery" });

      expect(response.status).toBe(429);
      expect(response.body.code).toBe("RATE_LIMIT_EXCEEDED");
      expect(response.headers["retry-after"]).toBeDefined();
      expect(response.headers["content-type"]).toMatch(/^application\/problem\+json/);
    });
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const response = await request(createApp()).get("/missing");

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("NOT_FOUND");
  });

  it("returns RFC 9457 problem details for AppError", async () => {
    const app = createApp({}, (configuredApp) => {
      configuredApp.get("/test/app-error", (_request, _response, next) => {
        next(new AppError(409, "CONFLICT", "Resource already exists", { resource: "bot" }));
      });
    });

    const response = await request(app).get("/test/app-error");

    expect(response.status).toBe(409);
    expect(response.headers["content-type"]).toMatch(/^application\/problem\+json/);
    expect(response.body).toMatchObject({
      type: "about:blank",
      title: "Conflict",
      status: 409,
      detail: "Resource already exists",
      code: "CONFLICT",
      requestId: response.headers["x-request-id"],
      details: { resource: "bot" },
    });
  });

  it("returns INVALID_JSON for malformed JSON", async () => {
    const app = createApp({}, (configuredApp) => {
      configuredApp.post("/test/json", (_request, response) => {
        response.status(204).end();
      });
    });

    const response = await request(app)
      .post("/test/json")
      .set("Content-Type", "application/json")
      .send('{"email":');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_JSON");
    expect(response.body.detail).toBe("Request body contains invalid JSON");
    expect(response.headers["content-type"]).toMatch(/^application\/problem\+json/);
  });
});
