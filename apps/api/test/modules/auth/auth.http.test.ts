import argon2 from "argon2";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";

import {
  createDatabaseClient,
  DuplicateEmailError,
  ExpiredEmailVerificationTokenError,
  UsedEmailVerificationTokenError,
  type AuthRepository,
  type AuthSessionRepository,
  type RegisterAccountInput,
} from "@sparkpilot/db";
import { createApp } from "../../../src/app";
import { createAccessToken, verifyAccessToken } from "../../../src/modules/auth/access-token";
import { createAuthService, type AuthService } from "../../../src/modules/auth/auth.service";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);
const registrationResponse = {
  user: { id: "user-1", email: "ada@example.com", name: "Ada" },
};

const validRequest = {
  email: " ADA@EXAMPLE.COM ",
  name: " Ada ",
  password: "correct horse battery",
};

const createTestMailer = () => ({ send: vi.fn().mockResolvedValue(undefined) });
const accessTokenConfig = {
  secret: "test-access-token-secret-at-least-32-bytes",
  ttlMinutes: 15,
};
const refreshTokenDays = 30;
const webAppUrl = "https://app.example.test";

function createTestSessionRepository(
  session: { userId: string; disabledAt: Date | null } | null = {
    userId: "user-1",
    disabledAt: null,
  },
): AuthSessionRepository {
  return {
    findActiveSessionByFamilyId: vi.fn(async (familyId: string) =>
      familyId === "session-1" ? session : null,
    ),
  };
}

function createTestAuthService(overrides: Partial<AuthService> = {}): AuthService {
  return {
    register: vi.fn(),
    login: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerification: vi.fn().mockResolvedValue({
      message: "If the account needs verification, an email has been sent.",
    }),
    ...overrides,
  };
}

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
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const authService = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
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
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app).post("/api/v1/auth/register").send(validRequest);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("validates request fields before calling registration service", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(async () => registrationResponse),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      verifyEmail: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validRequest, password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(authService.register).not.toHaveBeenCalled();
  });

  it("rejects organizationName because registration is account-only", async () => {
    const authService = createTestAuthService();
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validRequest, organizationName: "Analytical Engines" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(authService.register).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/verify-email", () => {
  it("verifies a valid token with 204", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn().mockResolvedValue(undefined),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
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
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi
        .fn()
        .mockRejectedValue(new UsedEmailVerificationTokenError()),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: "reused-verification-token" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VERIFICATION_TOKEN_INVALID");
  });

  it("returns 410 for an expired verification token", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi
        .fn()
        .mockRejectedValue(new ExpiredEmailVerificationTokenError()),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: "expired-verification-token" });

    expect(response.status).toBe(410);
    expect(response.body.code).toBe("VERIFICATION_TOKEN_EXPIRED");
  });

  it("validates token presence before calling the service", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      verifyEmail: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app).post("/api/v1/auth/verify-email").send({});

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(authService.verifyEmail).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/resend-verification", () => {
  it("returns 202 for a valid email and keeps the response generic", async () => {
    const authService = createTestAuthService();
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/resend-verification")
      .send({ email: " UNKNOWN@EXAMPLE.COM " });

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      message: "If the account needs verification, an email has been sent.",
    });
    expect(authService.resendVerification).toHaveBeenCalledWith({
      email: "unknown@example.com",
    });
  });

  it("rejects invalid email input before calling the service", async () => {
    const authService = createTestAuthService();
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/resend-verification")
      .send({ email: "not-an-email" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(authService.resendVerification).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/login", () => {
  it("returns 401 for a wrong password", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: await argon2.hash("correct horse battery"),
        emailVerifiedAt: new Date(),
        disabledAt: null,
      }),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ada@example.com", password: "wrong password" });

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_CREDENTIALS");
    expect(authRepository.createLoginSession).not.toHaveBeenCalled();
  });

  it("tells unverified users to verify email before login", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: await argon2.hash("correct horse battery"),
        emailVerifiedAt: null,
        disabledAt: null,
      }),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ada@example.com", password: "correct horse battery" });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({
      code: "EMAIL_NOT_VERIFIED",
      detail: expect.stringContaining("Check your email"),
    });
    expect(authRepository.createLoginSession).not.toHaveBeenCalled();
  });

  it("sets the secure refresh cookie without exposing its token in JSON", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: await argon2.hash("correct horse battery"),
        emailVerifiedAt: new Date(),
        disabledAt: null,
      }),
      createLoginSession: vi.fn().mockResolvedValue(true),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ada@example.com", password: "correct horse battery" });
    const cookie = response.headers["set-cookie"]?.[0];

    expect(response.status).toBe(200);
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body).not.toHaveProperty("refreshToken");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/api/v1/auth");
    expect(cookie).toContain("Max-Age=2592000");
    expect(authRepository.createLoginSession).toHaveBeenCalledOnce();
  });
});

describe("POST /api/v1/auth/refresh", () => {
  it("rotates the refresh cookie and returns a new access token", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi
        .fn()
        .mockResolvedValue({ status: "rotated", userId: "user-1", familyId: "family-1" }),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", "sparkpilot_refresh=old-refresh-token");

    expect(response.status).toBe(200);
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body).not.toHaveProperty("refreshToken");
    expect(response.headers["set-cookie"]?.[0]).toContain("HttpOnly");
    await expect(
      verifyAccessToken(response.body.accessToken, accessTokenConfig.secret),
    ).resolves.toMatchObject({ userId: "user-1", sid: "family-1" });
    expect(authRepository.rotateRefreshToken).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        replacementTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        replacementExpiresAt: expect.any(Date),
      }),
    );
  });

  it("returns 401 and revokes reused refresh-token families", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn().mockResolvedValue({ status: "reused" }),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const app = createApp({}, undefined, {
      database,
      services: {
        auth: createAuthService({
          authRepository,
          mailer: createTestMailer(),
          accessToken: accessTokenConfig,
          webAppUrl,
          refreshTokenDays,
        }),
      },
    });

    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", "sparkpilot_refresh=already-used-token");

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("REFRESH_TOKEN_REUSED");
  });

  it("rejects requests without a refresh cookie", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      verifyEmail: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app).post("/api/v1/auth/refresh");

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_REFRESH_TOKEN");
    expect(authService.refresh).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("revokes the current session family and clears the refresh cookie", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
      logoutAll: vi.fn(),
      verifyEmail: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", "sparkpilot_refresh=presented-token");

    expect(response.status).toBe(204);
    expect(authService.logout).toHaveBeenCalledWith("presented-token");
    expect(response.headers["set-cookie"]?.[0]).toContain("sparkpilot_refresh=;");
    expect(response.headers["set-cookie"]?.[0]).toContain("Path=/api/v1/auth");
    expect(response.headers["set-cookie"]?.[0]).toContain("HttpOnly");
    expect(response.headers["set-cookie"]?.[0]).toContain("Secure");
    expect(response.headers["set-cookie"]?.[0]).toContain("SameSite=Strict");
  });

  it("clears cookie and succeeds when no refresh token exists", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      verifyEmail: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app).post("/api/v1/auth/logout");

    expect(response.status).toBe(204);
    expect(authService.logout).not.toHaveBeenCalled();
    expect(response.headers["set-cookie"]?.[0]).toContain("sparkpilot_refresh=;");
  });
});

describe("POST /api/v1/auth/logout-all", () => {
  it("revokes all sessions for the presented user and clears the refresh cookie", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn().mockResolvedValue(undefined),
      verifyEmail: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/logout-all")
      .set("Cookie", "sparkpilot_refresh=presented-token");

    expect(response.status).toBe(204);
    expect(authService.logoutAll).toHaveBeenCalledWith("presented-token");
    expect(response.headers["set-cookie"]?.[0]).toContain("sparkpilot_refresh=;");
  });
});

describe("POST /api/v1/auth/forgot-password", () => {
  it("returns the same generic response after requesting a reset", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      forgotPassword: vi.fn().mockResolvedValue(undefined),
      resetPassword: vi.fn(),
      verifyEmail: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: " ADA@EXAMPLE.COM " });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      message: "If an account exists for this email, password reset instructions will be sent.",
    });
    expect(authService.forgotPassword).toHaveBeenCalledWith({ email: "ada@example.com" });
  });

  it("validates email before requesting a reset", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
      verifyEmail: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "not-an-email" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(authService.forgotPassword).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/reset-password", () => {
  it("resets the password with a validated token and returns 204", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn().mockResolvedValue(undefined),
      verifyEmail: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: " reset-token ", password: "new secure password" });

    expect(response.status).toBe(204);
    expect(authService.resetPassword).toHaveBeenCalledWith({
      token: "reset-token",
      password: "new secure password",
    });
  });

  describe("authenticated profile routes", () => {
    it("rejects requests without or with an invalid access token", async () => {
      const authService = createTestAuthService();
      const app = createApp({ JWT_SECRET: accessTokenConfig.secret }, undefined, {
        database,
        services: { auth: authService, authRepository: createTestSessionRepository() },
      });

      const missing = await request(app).get("/api/v1/auth/me");
      const invalid = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", "Bearer invalid-access-token");

      expect(missing.status).toBe(401);
      expect(missing.body.code).toBe("ACCESS_TOKEN_REQUIRED");
      expect(invalid.status).toBe(401);
      expect(invalid.body.code).toBe("INVALID_ACCESS_TOKEN");
      expect(authService.getProfile).not.toHaveBeenCalled();
    });

    it("rejects revoked or disabled sessions before reaching the profile service", async () => {
      const sessionCases = [
        null,
        { userId: "user-2", disabledAt: null },
        { userId: "user-1", disabledAt: new Date() },
      ];

      for (const session of sessionCases) {
        const authService = createTestAuthService();
        const authRepository = createTestSessionRepository(session);
        const app = createApp({ JWT_SECRET: accessTokenConfig.secret }, undefined, {
          database,
          services: { auth: authService, authRepository },
        });
        const token = (await createAccessToken("user-1", "session-1", accessTokenConfig)).token;

        const response = await request(app)
          .get("/api/v1/auth/me")
          .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
        expect(response.body.code).toBe("SESSION_REVOKED");
        expect(authRepository.findActiveSessionByFamilyId).toHaveBeenCalledOnce();
        expect(authService.getProfile).not.toHaveBeenCalled();
      }
    });

    it("rejects an unexpired access token immediately after its session is revoked", async () => {
      let active = true;
      const authService = createTestAuthService({
        getProfile: vi.fn().mockResolvedValue({
          id: "user-1",
          email: "ada@example.com",
          name: "Ada",
        }),
      });
      const authRepository: AuthSessionRepository = {
        findActiveSessionByFamilyId: vi.fn(async () =>
          active ? { userId: "user-1", disabledAt: null } : null,
        ),
      };
      const app = createApp({ JWT_SECRET: accessTokenConfig.secret }, undefined, {
        database,
        services: { auth: authService, authRepository },
      });
      const token = (await createAccessToken("user-1", "session-1", accessTokenConfig)).token;

      const beforeRevocation = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);
      active = false;
      const afterRevocation = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);

      expect(beforeRevocation.status).toBe(200);
      expect(afterRevocation.status).toBe(401);
      expect(afterRevocation.body.code).toBe("SESSION_REVOKED");
      expect(authRepository.findActiveSessionByFamilyId).toHaveBeenCalledTimes(2);
    });

    it("returns the authenticated user's profile", async () => {
      const profile = {
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        platformRole: "USER" as const,
      };
      const authService = createTestAuthService({
        getProfile: vi.fn().mockResolvedValue(profile),
      });
      const app = createApp({ JWT_SECRET: accessTokenConfig.secret }, undefined, {
        database,
        services: { auth: authService, authRepository: createTestSessionRepository() },
      });
      const token = (await createAccessToken("user-1", "session-1", accessTokenConfig)).token;

      const response = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(profile);
      expect(authService.getProfile).toHaveBeenCalledWith("user-1");
    });

    it("validates and applies profile updates", async () => {
      const profile = {
        id: "user-1",
        email: "ada@example.com",
        name: "Ada Byron",
        platformRole: "USER" as const,
      };
      const authService = createTestAuthService({
        updateProfile: vi.fn().mockResolvedValue(profile),
      });
      const app = createApp({ JWT_SECRET: accessTokenConfig.secret }, undefined, {
        database,
        services: { auth: authService, authRepository: createTestSessionRepository() },
      });
      const token = (await createAccessToken("user-1", "session-1", accessTokenConfig)).token;

      const response = await request(app)
        .patch("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ name: " Ada Byron " });
      const invalid = await request(app)
        .patch("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`)
        .send({});

      expect(response.status).toBe(200);
      expect(response.body).toEqual(profile);
      expect(authService.updateProfile).toHaveBeenCalledWith("user-1", { name: "Ada Byron" });
      expect(invalid.status).toBe(400);
      expect(invalid.body.code).toBe("VALIDATION_ERROR");
    });

    it("validates and changes the authenticated user's password", async () => {
      const authService = createTestAuthService({
        changePassword: vi.fn().mockResolvedValue(undefined),
      });
      const app = createApp({ JWT_SECRET: accessTokenConfig.secret }, undefined, {
        database,
        services: { auth: authService, authRepository: createTestSessionRepository() },
      });
      const token = (await createAccessToken("user-1", "session-1", accessTokenConfig)).token;

      const response = await request(app)
        .post("/api/v1/auth/change-password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: "old password", newPassword: "new password" });
      const invalid = await request(app)
        .post("/api/v1/auth/change-password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: "same password", newPassword: "same password" });

      expect(response.status).toBe(204);
      expect(authService.changePassword).toHaveBeenCalledWith("user-1", {
        currentPassword: "old password",
        newPassword: "new password",
      });
      expect(invalid.status).toBe(400);
      expect(invalid.body.code).toBe("VALIDATION_ERROR");
    });
  });

  it("rejects invalid reset input before calling the service", async () => {
    const authService = {
      getProfile: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(),
      logoutAll: vi.fn(),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
      verifyEmail: vi.fn(),
    } satisfies AuthService;
    const app = createApp({}, undefined, { database, services: { auth: authService } });

    const response = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: "", password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
    expect(authService.resetPassword).not.toHaveBeenCalled();
  });
});
