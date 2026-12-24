import { createHash } from "node:crypto";

import { afterAll, describe, expect, it, vi } from "vitest";

import {
  type AuthRepository,
  createDatabaseClient,
  DuplicateEmailError,
  ExpiredEmailVerificationTokenError,
  InvalidPasswordResetTokenError,
  UsedEmailVerificationTokenError,
} from "@sparkpilot/db";
import { AppError } from "../../../src/errors/AppError";
import { verifyAccessToken } from "../../../src/modules/auth/access-token";
import { createAuthService } from "../../../src/modules/auth/auth.service";
import { hashPassword, verifyPassword } from "../../../src/modules/auth/password";
import { MailDeliveryError } from "../../../src/infrastructure/mailer";

const database = createDatabaseClient(
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot",
);

afterAll(() => database.close());

const createTestMailer = () => ({ send: vi.fn().mockResolvedValue(undefined) });
const accessTokenConfig = {
  secret: "test-access-token-secret-at-least-32-bytes",
  ttlMinutes: 15,
};
const refreshTokenDays = 30;
const webAppUrl = "https://app.example.test";

function createAuthRepositoryStub(overrides: Partial<AuthRepository> = {}): AuthRepository {
  return {
    register: async () => {
      throw new Error("Unexpected register call");
    },
    findUserByEmail: async () => null,
    findUserById: async () => null,
    updateUserName: async () => null,
    updatePasswordHashIfUnchanged: async () => false,
    createLoginSession: async () => false,
    rotateRefreshToken: async () => ({ status: "invalid" }),
    revokeRefreshTokenFamily: async () => {},
    revokeAllRefreshTokens: async () => {},
    createPasswordResetToken: async () => false,
    consumePasswordResetToken: async () => {},
    replaceEmailVerificationToken: async () => false,
    consumeEmailVerificationToken: async () => {},
    ...overrides,
  };
}

describe("auth service", () => {
  it("maps duplicate email errors to a conflict AppError", async () => {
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

    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    const error = await service
      .register({
        email: "ada@example.com",
        name: "Ada",
        password: "correct horse battery",
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 409,
      code: "EMAIL_ALREADY_REGISTERED",
    });
  });

  it("hashes and stores a verification token before sending it", async () => {
    const authRepository = {
      register: vi.fn().mockResolvedValue({
        user: { id: "user-1", email: "ada@example.com", name: "Ada" },
      }),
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
    const mailer = createTestMailer();
    const service = createAuthService({
      authRepository,
      mailer,
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await service.register({
      email: "ada@example.com",
      name: "Ada",
      password: "correct horse battery",
    });

    expect(authRepository.register).toHaveBeenCalledOnce();
    const input = vi.mocked(authRepository.register).mock.calls[0]?.[0];
    expect(input?.emailVerificationTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(input?.emailVerificationExpiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "ada@example.com",
        subject: "Verify your SparkPilot email",
        html: expect.stringContaining("Verify your email address"),
        text: expect.stringContaining("https://app.example.test/verify-email#token="),
      }),
    );
  });

  it("keeps registration successful when verification email delivery fails", async () => {
    const authRepository = createAuthRepositoryStub({
      register: vi.fn().mockResolvedValue({
        user: { id: "user-1", email: "ada@example.com", name: "Ada" },
      }),
    });
    const mailer = {
      send: vi.fn().mockRejectedValue(new MailDeliveryError("Email provider request failed")),
    };
    const service = createAuthService({
      authRepository,
      mailer,
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await expect(
      service.register({
        email: "ada@example.com",
        name: "Ada",
        password: "correct horse battery",
      }),
    ).resolves.toMatchObject({
      user: { id: "user-1", email: "ada@example.com", name: "Ada" },
    });
  });

  it("resends only for eligible unverified accounts and hashes the token", async () => {
    const eligible = {
      id: "user-1",
      email: "ada@example.com",
      name: "Ada",
      passwordHash: "$argon2id$test",
      emailVerifiedAt: null,
      disabledAt: null,
    };
    const replaceEmailVerificationToken = vi.fn().mockResolvedValue(true);
    const authRepository = createAuthRepositoryStub({
      findUserByEmail: vi.fn().mockResolvedValue(eligible),
      replaceEmailVerificationToken,
    });
    const mailer = createTestMailer();
    const service = createAuthService({
      authRepository,
      mailer,
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await expect(service.resendVerification({ email: eligible.email })).resolves.toEqual({
      message: "If the account needs verification, an email has been sent.",
    });
    const input = replaceEmailVerificationToken.mock.calls[0]?.[0];
    expect(input?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(input?.minIntervalSeconds).toBe(60);
    expect(mailer.send).toHaveBeenCalledOnce();

    for (const account of [
      null,
      { ...eligible, emailVerifiedAt: new Date() },
      { ...eligible, disabledAt: new Date() },
    ]) {
      const blockedRepository = createAuthRepositoryStub({
        findUserByEmail: vi.fn().mockResolvedValue(account),
        replaceEmailVerificationToken: vi.fn().mockResolvedValue(true),
      });
      const blockedMailer = createTestMailer();
      const blockedService = createAuthService({
        authRepository: blockedRepository,
        mailer: blockedMailer,
        accessToken: accessTokenConfig,
        webAppUrl,
        refreshTokenDays,
      });

      await expect(
        blockedService.resendVerification({ email: "ada@example.com" }),
      ).resolves.toEqual({
        message: "If the account needs verification, an email has been sent.",
      });
      expect(blockedMailer.send).not.toHaveBeenCalled();
    }
  });

  it("does not send email when cooldown or daily cap blocks replacement", async () => {
    const authRepository = createAuthRepositoryStub({
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: "$argon2id$test",
        emailVerifiedAt: null,
        disabledAt: null,
      }),
      replaceEmailVerificationToken: vi.fn().mockResolvedValue(false),
    });
    const mailer = createTestMailer();
    const service = createAuthService({
      authRepository,
      mailer,
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await expect(service.resendVerification({ email: "ada@example.com" })).resolves.toEqual({
      message: "If the account needs verification, an email has been sent.",
    });
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it("maps expired and reused verification tokens to distinct errors", async () => {
    for (const [domainError, statusCode, code] of [
      [new ExpiredEmailVerificationTokenError(), 410, "VERIFICATION_TOKEN_EXPIRED"],
      [new UsedEmailVerificationTokenError(), 400, "VERIFICATION_TOKEN_INVALID"],
    ] as const) {
      const authRepository = {
        register: vi.fn(),
        findUserById: vi.fn(),
        updateUserName: vi.fn(),
        updatePasswordHashIfUnchanged: vi.fn(),
        findUserByEmail: vi.fn(),
        createLoginSession: vi.fn(),
        rotateRefreshToken: vi.fn(),
        consumeEmailVerificationToken: vi.fn().mockRejectedValue(domainError),
        replaceEmailVerificationToken: vi.fn(),
        revokeRefreshTokenFamily: vi.fn(),
        revokeAllRefreshTokens: vi.fn(),
        createPasswordResetToken: vi.fn(),
        consumePasswordResetToken: vi.fn(),
      } satisfies AuthRepository;
      const service = createAuthService({
        authRepository,
        mailer: createTestMailer(),
        accessToken: accessTokenConfig,
        webAppUrl,
        refreshTokenDays,
      });

      const error = await service
        .verifyEmail({ token: "verification-token" })
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode,
        code,
      });
    }
  });

  it("rejects wrong passwords with 401 without updating last login", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: await hashPassword("correct password"),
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
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await expect(
      service.login({ email: "ada@example.com", password: "wrong password" }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "INVALID_CREDENTIALS",
    });
    expect(authRepository.createLoginSession).not.toHaveBeenCalled();
  });

  it("blocks unverified and disabled accounts", async () => {
    const passwordHash = await hashPassword("correct password");

    for (const account of [
      { emailVerifiedAt: null, disabledAt: null, code: "EMAIL_NOT_VERIFIED" },
      { emailVerifiedAt: new Date(), disabledAt: new Date(), code: "ACCOUNT_DISABLED" },
    ]) {
      const authRepository = {
        register: vi.fn(),
        findUserById: vi.fn(),
        updateUserName: vi.fn(),
        updatePasswordHashIfUnchanged: vi.fn(),
        findUserByEmail: vi.fn().mockResolvedValue({
          id: "user-1",
          email: "ada@example.com",
          name: "Ada",
          passwordHash,
          emailVerifiedAt: account.emailVerifiedAt,
          disabledAt: account.disabledAt,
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
      const service = createAuthService({
        authRepository,
        mailer: createTestMailer(),
        accessToken: accessTokenConfig,
        webAppUrl,
        refreshTokenDays,
      });

      await expect(
        service.login({ email: "ada@example.com", password: "correct password" }),
      ).rejects.toMatchObject({
        statusCode: 403,
        code: account.code,
      });
      expect(authRepository.createLoginSession).not.toHaveBeenCalled();
    }
  });

  it("issues a 15-minute bearer token and updates last login", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash: await hashPassword("correct password"),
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
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    const result = await service.login({
      email: "ada@example.com",
      password: "correct password",
    });
    const familyId = vi.mocked(authRepository.createLoginSession).mock.calls[0]?.[0].familyId;

    expect(result).toMatchObject({
      user: { id: "user-1", email: "ada@example.com" },
      tokenType: "Bearer",
      expiresIn: 900,
      refreshTokenMaxAge: refreshTokenDays * 24 * 60 * 60 * 1000,
    });
    expect(familyId).toEqual(expect.any(String));
    expect(await verifyAccessToken(result.accessToken, accessTokenConfig.secret)).toEqual({
      userId: "user-1",
      sid: familyId,
    });
    expect(authRepository.createLoginSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        familyId: expect.any(String),
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
      }),
    );
    expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.refreshToken).not.toBe(
      vi.mocked(authRepository.createLoginSession).mock.calls[0]?.[0].tokenHash,
    );
  });

  it("hashes presented refresh tokens and rotates them", async () => {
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
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });
    const presentedToken = "presented-refresh-token";

    const result = await service.refresh(presentedToken);

    expect(authRepository.rotateRefreshToken).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenHash: createHash("sha256").update(presentedToken).digest("hex"),
        replacementTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        replacementExpiresAt: expect.any(Date),
      }),
    );
    expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.refreshToken).not.toBe(presentedToken);
    expect(result.expiresIn).toBe(900);
    expect(await verifyAccessToken(result.accessToken, accessTokenConfig.secret)).toEqual({
      userId: "user-1",
      sid: "family-1",
    });
  });

  it("rejects reused refresh tokens with 401", async () => {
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
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await expect(service.refresh("reused-refresh-token")).rejects.toMatchObject({
      statusCode: 401,
      code: "REFRESH_TOKEN_REUSED",
    });
  });

  it("hashes logout tokens before revoking their session family or user sessions", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });
    const token = "logout-refresh-token";
    const tokenHash = createHash("sha256").update(token).digest("hex");

    await service.logout(token);
    await service.logoutAll(token);

    expect(authRepository.revokeRefreshTokenFamily).toHaveBeenCalledWith(tokenHash);
    expect(authRepository.revokeAllRefreshTokens).toHaveBeenCalledWith(tokenHash);
  });

  it("stores only a hashed, expiring password reset token and sends a reset email", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn().mockResolvedValue(true),
      consumePasswordResetToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const mailer = createTestMailer();
    const service = createAuthService({
      authRepository,
      mailer,
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });
    const startedAt = Date.now();

    await service.forgotPassword({ email: "ada@example.com" });

    const tokenInput = vi.mocked(authRepository.createPasswordResetToken).mock.calls[0]?.[0];
    const message = vi.mocked(mailer.send).mock.calls[0]?.[0];
    const actionUrl = message?.text.match(/Reset password: (\S+)/)?.[1];
    const token = actionUrl ? new URL(actionUrl).hash.replace(/^#token=/, "") : null;
    expect(tokenInput?.email).toBe("ada@example.com");
    expect(tokenInput?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenInput?.expiresAt.getTime()).toBeGreaterThan(startedAt + 59 * 60 * 1000);
    expect(tokenInput?.expiresAt.getTime()).toBeLessThanOrEqual(startedAt + 60 * 60 * 1000 + 1000);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(
      createHash("sha256")
        .update(token ?? "")
        .digest("hex"),
    ).toBe(tokenInput?.tokenHash);
    expect(message).toMatchObject({
      to: "ada@example.com",
      subject: "Reset your SparkPilot password",
    });
    expect(message?.html).toContain('<table role="presentation"');
    expect(message?.text).toContain("https://app.example.test/reset-password#token=");
    expect(message?.text).toContain("This link expires in 1 hour.");
  });

  it("does not send reset email when account does not exist", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn().mockResolvedValue(false),
      consumePasswordResetToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const mailer = createTestMailer();
    const service = createAuthService({
      authRepository,
      mailer,
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await service.forgotPassword({ email: "missing@example.com" });

    expect(authRepository.createPasswordResetToken).toHaveBeenCalledOnce();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it("hashes new passwords and reset tokens before consuming a reset", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });
    const token = "password-reset-token";
    const password = "new secure password";

    await service.resetPassword({ token, password });

    const input = vi.mocked(authRepository.consumePasswordResetToken).mock.calls[0]?.[0];
    expect(input).toBeDefined();
    if (!input) {
      throw new Error("Reset request did not reach the auth repository");
    }
    expect(input?.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(input?.passwordHash).not.toBe(password);
    expect(input?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(password, input.passwordHash)).toBe(true);
  });

  it("maps invalid, expired, and reused password reset tokens to a bad request", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserById: vi.fn(),
      updateUserName: vi.fn(),
      updatePasswordHashIfUnchanged: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      revokeRefreshTokenFamily: vi.fn(),
      revokeAllRefreshTokens: vi.fn(),
      createPasswordResetToken: vi.fn(),
      consumePasswordResetToken: vi.fn().mockRejectedValue(new InvalidPasswordResetTokenError()),
      consumeEmailVerificationToken: vi.fn(),
      replaceEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await expect(
      service.resetPassword({ token: "invalid-token", password: "new secure password" }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_PASSWORD_RESET_TOKEN",
    });
  });

  it("returns and updates the authenticated user's profile", async () => {
    const user = {
      id: "user-1",
      email: "ada@example.com",
      name: "Ada",
      platformRole: "USER" as const,
      passwordHash: "stored-hash",
      emailVerifiedAt: new Date(),
      disabledAt: null,
    };
    const updatedProfile = {
      id: user.id,
      email: user.email,
      name: "Ada Byron",
      platformRole: "USER" as const,
    };
    const authRepository = createAuthRepositoryStub({
      findUserById: vi.fn().mockResolvedValue(user),
      updateUserName: vi.fn().mockResolvedValue(updatedProfile),
    });
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await expect(service.getProfile(user.id)).resolves.toEqual({
      id: user.id,
      email: user.email,
      name: user.name,
      platformRole: "USER",
    });
    await expect(service.updateProfile(user.id, { name: "Ada Byron" })).resolves.toEqual(
      updatedProfile,
    );
    expect(authRepository.updateUserName).toHaveBeenCalledWith(user.id, "Ada Byron");
  });

  it("hashes new passwords and revokes sessions only after verifying current password", async () => {
    const oldPassword = "old secure password";
    const newPassword = "new secure password";
    const passwordHash = await hashPassword(oldPassword);
    const authRepository = createAuthRepositoryStub({
      findUserById: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        passwordHash,
        emailVerifiedAt: new Date(),
        disabledAt: null,
      }),
      updatePasswordHashIfUnchanged: vi.fn().mockResolvedValue(true),
    });
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      webAppUrl,
      refreshTokenDays,
    });

    await service.changePassword("user-1", { currentPassword: oldPassword, newPassword });

    const input = vi.mocked(authRepository.updatePasswordHashIfUnchanged).mock.calls[0]?.[0];
    expect(input?.userId).toBe("user-1");
    expect(input?.expectedPasswordHash).toBe(passwordHash);
    expect(input?.passwordHash).toMatch(/^\$argon2id\$/);
    if (!input) {
      throw new Error("Password change did not reach the auth repository");
    }
    expect(await verifyPassword(newPassword, input.passwordHash)).toBe(true);

    await expect(
      service.changePassword("user-1", { currentPassword: "wrong password", newPassword }),
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_CURRENT_PASSWORD" });
    expect(authRepository.updatePasswordHashIfUnchanged).toHaveBeenCalledOnce();
  });
});
