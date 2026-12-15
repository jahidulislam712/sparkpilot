import { describe, expect, it } from "vitest";

import { ApiError } from "../lib/api-client";
import { getVerifyEmailFailureKind, getVerifyEmailFailureText } from "../lib/verify-email-errors";

describe("verify email failure copy", () => {
  it("maps expired, invalid, and other failures", () => {
    expect(
      getVerifyEmailFailureKind(
        new ApiError({
          status: 410,
          code: "VERIFICATION_TOKEN_EXPIRED",
          message: "Expired",
          details: null,
        }),
      ),
    ).toBe("expired");

    expect(
      getVerifyEmailFailureKind(
        new ApiError({
          status: 400,
          code: "VERIFICATION_TOKEN_INVALID",
          message: "Invalid",
          details: null,
        }),
      ),
    ).toBe("invalid");

    expect(
      getVerifyEmailFailureKind(
        new ApiError({
          status: 503,
          code: "INTERNAL_SERVER_ERROR",
          message: "boom",
          details: null,
        }),
      ),
    ).toBe("other");

    expect(getVerifyEmailFailureKind(new Error("offline"))).toBe("other");
  });

  it("returns the three user-facing failure texts", () => {
    expect(getVerifyEmailFailureText("expired")).toContain("expired");
    expect(getVerifyEmailFailureText("invalid")).toContain("invalid");
    expect(getVerifyEmailFailureText("other")).toBe("Something went wrong, try again");
  });
});
