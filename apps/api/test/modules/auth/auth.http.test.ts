import argon2 from "argon2";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import {
  createDatabaseClient,
  DuplicateEmailError,
  UsedEmailVerificationTokenError,
  type AuthRepository,
  type RegisterAccountInput,
} from "@sparkpilot/db";
import { createApp } from "../../../src/app";
import { createAuthService, type AuthService } from "../../../src/modules/auth/auth.service";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);
const registrationResponse = {
  user: { id: "user-1", email: "ada@example.com", name: "Ada" },
  organization: { id: "org-1", name: "Analytical Engines", slug: "analytical-engines-a1b2c3" },
};

const validRequest = {
  email: " ADA@EXAMPLE.COM ",
  name: " Ada ",
  password: "correct horse battery",
  organizationName: "Analytical Engines",
};

const createTestMailer = () => ({ send: vi.fn().mockResolvedValue(undefined) });
const accessTokenConfig = {
  secret: "test-access-token-secret-at-least-32-bytes",
  ttlMinutes: 15,
};

afterAll(() => database.close());

describe("POST /api/v1/auth/register", () => {
  it("normalizes email, hashes password, and returns account without hash", async () => {
    let capturedInput: RegisterAccountInput | undefined;
    const register = vi.fn(async (input: RegisterAccountInput) => {
      capturedInput = input;
      return registrationResponse;
    });
    const authRepository = {
      register,
      findUserByEmail: vi.fn(),
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const authService = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
    });
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app).post("/api/v1/auth/register").send(validRequest);

    expect(response.status).toBe(201);
    expect(response.body).toEqual(registrationResponse);
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(register).toHaveBeenCalledOnce();
    expect(register).toHaveBeenCalledWith(
      expect.objectContaining({ email: "ada@example.com", name: "Ada" }),
    );
    expect(capturedInput).toBeDefined();
    if (!capturedInput) {
      throw new Error("Registration service did not receive account input");
    }
    expect(capturedInput.passwordHash).not.toBe(validRequest.password);
    expect(await argon2.verify(capturedInput.passwordHash, validRequest.password)).toBe(true);
    expect(capturedInput.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("rejects duplicate email with a conflict response", async () => {
    const authRepository = {
      register: vi.fn().mockRejectedValue(new DuplicateEmailError()),
      findUserByEmail: vi.fn(),
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
        }),
      },
    });

    const response = await request(app).post("/api/v1/auth/register").send(validRequest);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("validates request fields before calling registration service", async () => {
    const authService = {
      register: vi.fn(async () => registrationResponse),
      login: vi.fn(),
      verifyEmail: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validRequest, password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(authService.register).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/verify-email", () => {
  it("verifies a valid token with 204", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserByEmail: vi.fn(),
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn().mockResolvedValue(undefined),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: "valid-verification-token" });

    expect(response.status).toBe(204);
    expect(authRepository.consumeEmailVerificationToken).toHaveBeenCalledOnce();
  });

  it("rejects reused or invalid verification tokens", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserByEmail: vi.fn(),
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi
        .fn()
        .mockRejectedValue(new UsedEmailVerificationTokenError()),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: "reused-verification-token" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_EMAIL_VERIFICATION_TOKEN");
  });

  it("validates token presence before calling the service", async () => {
    const authService = {
      register: vi.fn(),
      login: vi.fn(),
      verifyEmail: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app).post("/api/v1/auth/verify-email").send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(authService.verifyEmail).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/login", () => {
  it("returns 401 for a wrong password", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: await argon2.hash("correct horse battery"),
        emailVerifiedAt: new Date(),
        disabledAt: null,
      }),
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ada@example.com", password: "wrong password" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(authRepository.recordSuccessfulLogin).not.toHaveBeenCalled();
  });

  it("tells unverified users to verify email before login", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: await argon2.hash("correct horse battery"),
        emailVerifiedAt: null,
        disabledAt: null,
      }),
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ada@example.com", password: "correct horse battery" });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: "EMAIL_NOT_VERIFIED",
      message: expect.stringContaining("Check your email"),
    });
    expect(authRepository.recordSuccessfulLogin).not.toHaveBeenCalled();
  });
});
