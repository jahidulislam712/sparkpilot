import { createHash, randomUUID } from "node:crypto";

import { env } from "@sparkpilot/config/env";
import {
  createAuthRepository,
  createDatabaseClient,
  type RegisterAccountInput,
} from "@sparkpilot/db";
import request from "supertest";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../../src/app";
import { createMailer } from "../../../src/infrastructure/mailer";
import { createAuthService } from "../../../src/modules/auth/auth.service";
import { hashPassword, verifyPassword } from "../../../src/modules/auth/password";

const databaseUrl = env.TEST_DATABASE_URL;
const database = databaseUrl ? createDatabaseClient(databaseUrl) : undefined;
const created: Array<{ email: string; organizationSlug: string }> = [];
const mailpitBaseUrl = `http://127.0.0.1:${env.MAILPIT_HTTP_PORT}`;

function getTestDatabase() {
  if (!database) {
    throw new Error("TEST_DATABASE_URL is required for password reset integration tests");
  }
  return database;
}

function createInput(suffix: string): RegisterAccountInput {
  return {
    email: `password-reset-${suffix}@example.test`,
    name: "Password Reset Test",
    passwordHash: "$argon2id$test-hash",
    organizationName: "Password Reset Test Organization",
    organizationSlug: `password-reset-${suffix}`,
    emailVerificationTokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
    emailVerificationExpiresAt: new Date(Date.now() + 60_000),
  };
}

async function removeCreatedRecords(): Promise<void> {
  if (!database) {
    return;
  }
  const records = created.splice(0);
  for (const email of new Set(records.map((record) => record.email))) {
    await database.orm.public.User.where({ email }).deleteAll();
  }
  for (const slug of new Set(records.map((record) => record.organizationSlug))) {
    await database.orm.public.Organization.where({ slug }).deleteAll();
  }
}

async function waitForResetToken(email: string): Promise<string> {
  const url = new URL("/view/latest.txt", mailpitBaseUrl);
  url.searchParams.set("query", `to:${email}`);

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const response = await fetch(url);
    if (response.ok) {
      const body = await response.text();
      const actionUrl = body.match(/Reset password: (\S+)/)?.[1];
      const token = actionUrl ? new URL(actionUrl).searchParams.get("token") : null;
      if (!token) {
        throw new Error("Mailpit password reset email did not include an action link");
      }
      return token;
    }

    if (response.status !== 404) {
      throw new Error(`Mailpit returned HTTP ${response.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error("Timed out waiting for password reset email in Mailpit");
}

afterEach(removeCreatedRecords);
afterAll(async () => database?.close());

describe.skipIf(!databaseUrl)("password reset integration through Mailpit", () => {
  it("sends a reset email, changes password, and revokes refresh sessions", async () => {
    const db = getTestDatabase();
    const input = createInput(randomUUID());
    created.push(input);
    const authRepository = createAuthRepository(db);
    const account = await authRepository.register({
      ...input,
      passwordHash: await hashPassword("old secure password"),
    });
    await db.orm.public.User.whereUnique({ id: account.user.id }).update({
      emailVerifiedAt: new Date(),
    });

    const refreshTokenHash = createHash("sha256").update(randomUUID()).digest("hex");
    const refreshExpiresAt = new Date(Date.now() + 60_000);
    expect(
      await authRepository.createLoginSession({
        userId: account.user.id,
        familyId: randomUUID(),
        tokenHash: refreshTokenHash,
        expiresAt: refreshExpiresAt,
      }),
    ).toBe(true);

    const authService = createAuthService({
      authRepository,
      mailer: createMailer({
        mode: "smtp",
        host: "127.0.0.1",
        port: env.MAILPIT_SMTP_PORT,
        secure: false,
        from: "no-reply@sparkpilot.local",
      }),
      accessToken: {
        secret: "password-reset-integration-secret-at-least-32-bytes",
        ttlMinutes: 15,
      },
      refreshTokenDays: 30,
      webAppUrl: env.WEB_APP_URL,
    });
    const app = createApp({ NODE_ENV: "test" }, undefined, {
      database: db,
      services: { auth: authService },
    });

    const forgotResponse = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: input.email });

    expect(forgotResponse.status).toBe(200);
    expect(forgotResponse.body.message).toContain("If an account exists");

    const token = await waitForResetToken(input.email);
    const newPassword = "new secure password";
    const resetResponse = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: newPassword });

    expect(resetResponse.status).toBe(204);

    const user = await db.orm.public.User.whereUnique({ id: account.user.id })
      .select("passwordHash")
      .first();
    const activeRefreshTokens = await db.orm.public.RefreshToken.where({
      userId: account.user.id,
      revokedAt: null,
    }).all();
    expect(user).not.toBeNull();
    if (!user) {
      throw new Error("Password reset did not update the account");
    }
    expect(await verifyPassword(newPassword, user.passwordHash)).toBe(true);
    expect(await verifyPassword("old secure password", user.passwordHash)).toBe(false);
    expect(activeRefreshTokens).toHaveLength(0);

    const replayResponse = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "another secure password" });
    expect(replayResponse.status).toBe(400);
    expect(replayResponse.body.error.code).toBe("INVALID_PASSWORD_RESET_TOKEN");
    expect(
      await authRepository.rotateRefreshToken({
        tokenHash: refreshTokenHash,
        replacementTokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
        replacementExpiresAt: refreshExpiresAt,
      }),
    ).toEqual({ status: "invalid" });
  }, 20_000);
});
