import { createHash } from "node:crypto";

import { afterAll, describe, expect, it, vi } from "vitest";

import {
  type AuthRepository,
  createDatabaseClient,
  DuplicateEmailError,
  ExpiredEmailVerificationTokenError,
  UsedEmailVerificationTokenError,
} from "@sparkpilot/db";
import { AppError } from "../../../src/errors/AppError";
import { verifyAccessToken } from "../../../src/modules/auth/access-token";
import { createAuthService } from "../../../src/modules/auth/auth.service";
import { hashPassword } from "../../../src/modules/auth/password";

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

describe("auth service", () => {
  it("maps duplicate email errors to a conflict AppError", async () => {
    const authRepository = {
      register: vi.fn().mockRejectedValue(new DuplicateEmailError()),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;

    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      refreshTokenDays,
    });

    const error = await service
      .register({
        email: "ada@example.com",
        name: "Ada",
        password: "correct horse battery",
        organizationName: "Analytical Engines",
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
        organization: { id: "org-1", name: "Analytical Engines", slug: "engines-1" },
      }),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const mailer = createTestMailer();
    const service = createAuthService({
      authRepository,
      mailer,
      accessToken: accessTokenConfig,
      refreshTokenDays,
    });

    await service.register({
      email: "ada@example.com",
      name: "Ada",
      password: "correct horse battery",
      organizationName: "Analytical Engines",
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
        text: expect.stringContaining("Verify your email address by entering this token:"),
      }),
    );
  });

  it("maps expired and reused verification tokens to bad requests", async () => {
    for (const domainError of [
      new ExpiredEmailVerificationTokenError(),
      new UsedEmailVerificationTokenError(),
    ]) {
      const authRepository = {
        register: vi.fn(),
        findUserByEmail: vi.fn(),
        createLoginSession: vi.fn(),
        rotateRefreshToken: vi.fn(),
        consumeEmailVerificationToken: vi.fn().mockRejectedValue(domainError),
      } satisfies AuthRepository;
      const service = createAuthService({
        authRepository,
        mailer: createTestMailer(),
        accessToken: accessTokenConfig,
        refreshTokenDays,
      });

      const error = await service
        .verifyEmail({ token: "verification-token" })
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 400,
        code: "INVALID_EMAIL_VERIFICATION_TOKEN",
      });
    }
  });

  it("rejects wrong passwords with 401 without updating last login", async () => {
    const authRepository = {
      register: vi.fn(),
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
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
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
      } satisfies AuthRepository;
      const service = createAuthService({
        authRepository,
        mailer: createTestMailer(),
        accessToken: accessTokenConfig,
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
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      refreshTokenDays,
    });

    const result = await service.login({
      email: "ada@example.com",
      password: "correct password",
    });

    expect(result).toMatchObject({
      user: { id: "user-1", email: "ada@example.com" },
      tokenType: "Bearer",
      expiresIn: 900,
      refreshTokenMaxAge: refreshTokenDays * 24 * 60 * 60 * 1000,
    });
    expect(await verifyAccessToken(result.accessToken, accessTokenConfig.secret)).toEqual({
      userId: "user-1",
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
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn().mockResolvedValue({ status: "rotated", userId: "user-1" }),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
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
  });

  it("rejects reused refresh tokens with 401", async () => {
    const authRepository = {
      register: vi.fn(),
      findUserByEmail: vi.fn(),
      createLoginSession: vi.fn(),
      rotateRefreshToken: vi.fn().mockResolvedValue({ status: "reused" }),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
      refreshTokenDays,
    });

    await expect(service.refresh("reused-refresh-token")).rejects.toMatchObject({
      statusCode: 401,
      code: "REFRESH_TOKEN_REUSED",
    });
  });
});
