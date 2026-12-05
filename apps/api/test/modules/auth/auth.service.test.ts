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

describe("auth service", () => {
  it("maps duplicate email errors to a conflict AppError", async () => {
    const authRepository = {
      register: vi.fn().mockRejectedValue(new DuplicateEmailError()),
      findUserByEmail: vi.fn(),
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;

    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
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
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const mailer = createTestMailer();
    const service = createAuthService({ authRepository, mailer, accessToken: accessTokenConfig });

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
        recordSuccessfulLogin: vi.fn(),
        consumeEmailVerificationToken: vi.fn().mockRejectedValue(domainError),
      } satisfies AuthRepository;
      const service = createAuthService({
        authRepository,
        mailer: createTestMailer(),
        accessToken: accessTokenConfig,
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
      recordSuccessfulLogin: vi.fn(),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
    });

    await expect(
      service.login({ email: "ada@example.com", password: "wrong password" }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "INVALID_CREDENTIALS",
    });
    expect(authRepository.recordSuccessfulLogin).not.toHaveBeenCalled();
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
        recordSuccessfulLogin: vi.fn(),
        consumeEmailVerificationToken: vi.fn(),
      } satisfies AuthRepository;
      const service = createAuthService({
        authRepository,
        mailer: createTestMailer(),
        accessToken: accessTokenConfig,
      });

      await expect(
        service.login({ email: "ada@example.com", password: "correct password" }),
      ).rejects.toMatchObject({
        statusCode: 403,
        code: account.code,
      });
      expect(authRepository.recordSuccessfulLogin).not.toHaveBeenCalled();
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
      recordSuccessfulLogin: vi.fn().mockResolvedValue(true),
      consumeEmailVerificationToken: vi.fn(),
    } satisfies AuthRepository;
    const service = createAuthService({
      authRepository,
      mailer: createTestMailer(),
      accessToken: accessTokenConfig,
    });

    const result = await service.login({
      email: "ada@example.com",
      password: "correct password",
    });

    expect(result).toMatchObject({
      user: { id: "user-1", email: "ada@example.com" },
      tokenType: "Bearer",
      expiresIn: 900,
    });
    expect(await verifyAccessToken(result.accessToken, accessTokenConfig.secret)).toEqual({
      userId: "user-1",
    });
    expect(authRepository.recordSuccessfulLogin).toHaveBeenCalledWith("user-1");
  });
});
