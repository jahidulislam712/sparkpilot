import argon2 from "argon2";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import {
  createDatabaseClient,
  DuplicateEmailError,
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
    } satisfies AuthRepository;
    const authService = createAuthService({ authRepository });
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
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: { auth: createAuthService({ authRepository }) },
    });

    const response = await request(app).post("/api/v1/auth/register").send(validRequest);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("validates request fields before calling registration service", async () => {
    const authService = {
      register: vi.fn(async () => registrationResponse),
      login: vi.fn(),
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
