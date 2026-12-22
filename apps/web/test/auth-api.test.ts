import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearApiSession, getApiAccessToken } from "../lib/api-client";
import { SESSION_MARKER_COOKIE } from "../lib/session-marker";
import {
  confirmPasswordReset,
  loginAccount,
  registerAccount,
  requestPasswordReset,
  resendVerificationEmail,
  verifyEmailToken,
} from "../lib/auth-api";

process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:3100";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  clearApiSession();
});

afterEach(() => {
  clearApiSession();
  vi.unstubAllGlobals();
});

describe("auth API client helpers", () => {
  it("registers an account without attaching refresh retries", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ user: { id: "u1", email: "ada@example.com", name: "Ada" } }, 201),
    );

    const result = await registerAccount({
      name: "Ada",
      email: "ada@example.com",
      password: "correct horse",
    });

    expect(result.user.email).toBe("ada@example.com");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:3100/api/v1/auth/register",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
  });

  it("stores the access token in memory after login", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        user: { id: "u1", email: "ada@example.com", name: "Ada" },
        accessToken: "jwt-access-token",
        tokenType: "Bearer",
        expiresIn: 900,
      }),
    );

    const session = await loginAccount({
      email: "ada@example.com",
      password: "correct horse",
    });

    expect(session.accessToken).toBe("jwt-access-token");
    expect(getApiAccessToken()).toBe("jwt-access-token");
    expect(document.cookie).toContain(SESSION_MARKER_COOKIE);
  });

  it("verifies email tokens without module-level dedupe", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await verifyEmailToken({ token: "single-use-token" });
    await verifyEmailToken({ token: "single-use-token" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("forwards abort signals to verify-email requests", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementationOnce((_input, init) => {
      expect(init?.signal).toBe(controller.signal);
      return Promise.resolve(new Response(null, { status: 204 }));
    });

    await verifyEmailToken({ token: "abortable-token" }, { signal: controller.signal });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("calls resend verification, forgot password, and reset password endpoints", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "Sent" }, 202))
      .mockResolvedValueOnce(jsonResponse({ message: "Reset sent" }, 200))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const resend = await resendVerificationEmail({ email: "ada@example.com" });
    const forgot = await requestPasswordReset({ email: "ada@example.com" });
    await confirmPasswordReset({ token: "reset-tok", password: "new password" });

    expect(resend).toEqual({ message: "Sent" });
    expect(forgot).toEqual({ message: "Reset sent" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
