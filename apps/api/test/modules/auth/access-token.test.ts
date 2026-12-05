import { describe, expect, it } from "vitest";

import { AppError } from "../../../src/errors/AppError";
import { createAccessToken, verifyAccessToken } from "../../../src/modules/auth/access-token";

const secret = "test-access-token-secret-at-least-32-bytes";

describe("access tokens", () => {
  it("rejects tampered tokens with 401", async () => {
    const { token } = await createAccessToken("user-1", { secret, ttlMinutes: 15 });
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
