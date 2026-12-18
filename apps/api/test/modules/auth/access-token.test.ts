import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";

import { AppError } from "../../../src/errors/AppError";
import { createAccessToken, verifyAccessToken } from "../../../src/modules/auth/access-token";

const secret = "test-access-token-secret-at-least-32-bytes";

describe("access tokens", () => {
  it("includes the refresh-session family ID in verified claims", async () => {
    const { token } = await createAccessToken("user-1", "session-1", {
      secret,
      ttlMinutes: 15,
    });

    await expect(verifyAccessToken(token, secret)).resolves.toEqual({
      userId: "user-1",
      sid: "session-1",
    });
  });

  it("rejects tokens without a session ID", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("sparkpilot-api")
      .setAudience("sparkpilot-api")
      .setSubject("user-1")
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(secret));

    const error = await verifyAccessToken(token, secret).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 401, code: "INVALID_ACCESS_TOKEN" });
  });

  it("uses INVALID_ACCESS_TOKEN for expired tokens", async () => {
    const token = await new SignJWT({ sid: "session-1" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("sparkpilot-api")
      .setAudience("sparkpilot-api")
      .setSubject("user-1")
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) - 1)
      .sign(new TextEncoder().encode(secret));

    const error = await verifyAccessToken(token, secret).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 401, code: "INVALID_ACCESS_TOKEN" });
  });

  it("rejects tampered tokens with 401", async () => {
    const { token } = await createAccessToken("user-1", "session-1", {
      secret,
      ttlMinutes: 15,
    });
    const segments = token.split(".");
    const signature = segments[2];
    if (!segments[0] || !segments[1] || !signature) {
      throw new Error("Generated access token has an invalid shape");
    }
    const tamperedToken = `${segments[0]}.${segments[1]}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;

    const error = await verifyAccessToken(tamperedToken, secret).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 401,
      code: "INVALID_ACCESS_TOKEN",
    });
  });
});
