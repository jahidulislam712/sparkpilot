import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiFetch,
  clearApiSession,
  endApiSession,
  getApiAccessToken,
  setApiAccessToken,
} from "../lib/api-client";
import { bindSessionExpiration, createQueryClient } from "../lib/query-client";
import { SESSION_MARKER_COOKIE, clearSessionMarker } from "../lib/session-marker";

process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:3100";

const fetchMock = vi.fn<typeof fetch>();

function hasMarker(): boolean {
  return document.cookie.includes(SESSION_MARKER_COOKIE);
}

function jsonResponse(payload: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", ...Object.fromEntries(new Headers(headers)) },
  });
}

function authError(code: string, message = code): Response {
  return jsonResponse(
    {
      type: "about:blank",
      title: "Unauthorized",
      status: 401,
      detail: message,
      code,
      details: null,
    },
    401,
  );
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

describe("apiFetch", () => {
  it("does not expire the session for an anonymous visitor on an optional request", async () => {
    fetchMock.mockImplementation(async (input) =>
      authError(
        String(input).endsWith("/auth/refresh") ? "INVALID_REFRESH_TOKEN" : "ACCESS_TOKEN_REQUIRED",
      ),
    );
    const onSessionExpired = vi.fn();
    const unbind = bindSessionExpiration(createQueryClient(), onSessionExpired);
    // Re-arm the notification, which an earlier test may have consumed.
    setApiAccessToken("stale-token");
    clearApiSession();

    await expect(apiFetch("/auth/me", { optionalSession: true })).rejects.toMatchObject({
      status: 401,
    });
    expect(onSessionExpired).not.toHaveBeenCalled();

    await expect(apiFetch("/protected")).rejects.toMatchObject({ status: 401 });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    unbind();
  });

  it("uses one refresh request for concurrent expired-token requests", async () => {
    let refreshRequests = 0;
    let protectedRequests = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        refreshRequests += 1;
        return jsonResponse({
          accessToken: "fresh-token",
          tokenType: "Bearer",
          expiresIn: 900,
        });
      }

      protectedRequests += 1;
      const authorization = new Headers(init?.headers).get("authorization");
      if (authorization !== "Bearer fresh-token") {
        return authError("ACCESS_TOKEN_REQUIRED");
      }
      return jsonResponse({ ok: true });
    });

    setApiAccessToken("expired-token");
    clearSessionMarker();

    const [first, second] = await Promise.all([
      apiFetch<{ ok: boolean }>("/protected"),
      apiFetch<{ ok: boolean }>("/protected"),
    ]);

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(refreshRequests).toBe(1);
    expect(protectedRequests).toBe(4);
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe("include");
    expect(hasMarker()).toBe(true);
  });

  it("does not refresh login failures", async () => {
    fetchMock.mockResolvedValue(authError("INVALID_ACCESS_TOKEN"));

    await expect(
      apiFetch("/auth/login", { method: "POST", body: { email: "user@example.com" } }),
    ).rejects.toMatchObject({
      name: "ApiError",
      code: "INVALID_ACCESS_TOKEN",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refreshes revoked sessions before retrying protected requests", async () => {
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).endsWith("/auth/refresh")) {
        return jsonResponse({
          accessToken: "fresh-token",
          tokenType: "Bearer",
          expiresIn: 900,
        });
      }

      const authorization = new Headers(init?.headers).get("authorization");
      if (authorization !== "Bearer fresh-token") {
        return authError("SESSION_REVOKED");
      }
      return jsonResponse({ ok: true });
    });

    setApiAccessToken("revoked-token");

    await expect(apiFetch("/protected")).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getApiAccessToken()).toBe("fresh-token");
  });

  it("does not refresh 401 responses without an access-token error code", async () => {
    fetchMock.mockResolvedValue(authError("INVALID_CREDENTIALS"));

    await expect(apiFetch("/protected")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("clears the session when refresh fails with 401", async () => {
    const queryClient = createQueryClient();
    const onSessionExpired = vi.fn();
    const unbind = bindSessionExpiration(queryClient, onSessionExpired);
    queryClient.setQueryData(["private"], { value: "cached" });

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith("/auth/refresh")) {
        return authError("INVALID_REFRESH_TOKEN");
      }
      return authError("INVALID_ACCESS_TOKEN");
    });
    setApiAccessToken("expired-token");

    await expect(apiFetch("/protected")).rejects.toMatchObject({
      code: "INVALID_REFRESH_TOKEN",
    });

    expect(getApiAccessToken()).toBeUndefined();
    expect(hasMarker()).toBe(false);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    unbind();
    queryClient.clear();
  });

  it("does not fire the session-expired handler after a deliberate sign-out", async () => {
    const queryClient = createQueryClient();
    const onSessionExpired = vi.fn();
    const unbind = bindSessionExpiration(queryClient, onSessionExpired);

    fetchMock.mockImplementation(async () => authError("INVALID_REFRESH_TOKEN"));
    setApiAccessToken("access-token");
    endApiSession();

    await expect(apiFetch("/protected")).rejects.toMatchObject({ status: 401 });

    expect(hasMarker()).toBe(false);
    expect(onSessionExpired).not.toHaveBeenCalled();
    unbind();
    queryClient.clear();
  });

  it("keeps the session when refresh fails with NETWORK_ERROR or 5xx", async () => {
    const queryClient = createQueryClient();
    const onSessionExpired = vi.fn();
    const unbind = bindSessionExpiration(queryClient, onSessionExpired);
    queryClient.setQueryData(["private"], { value: "cached" });

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith("/auth/refresh")) {
        throw new TypeError("fetch failed");
      }
      return authError("INVALID_ACCESS_TOKEN");
    });
    setApiAccessToken("expired-token");

    await expect(apiFetch("/protected")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      status: 0,
    });

    expect(getApiAccessToken()).toBe("expired-token");
    expect(hasMarker()).toBe(true);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(1);
    expect(onSessionExpired).not.toHaveBeenCalled();

    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith("/auth/refresh")) {
        return jsonResponse(
          {
            type: "about:blank",
            title: "Service Unavailable",
            status: 503,
            detail: "boom",
            code: "INTERNAL_SERVER_ERROR",
            details: null,
          },
          503,
        );
      }
      return authError("INVALID_ACCESS_TOKEN");
    });

    await expect(apiFetch("/protected")).rejects.toMatchObject({
      status: 503,
      code: "INTERNAL_SERVER_ERROR",
    });

    expect(getApiAccessToken()).toBe("expired-token");
    expect(onSessionExpired).not.toHaveBeenCalled();
    unbind();
    queryClient.clear();
  });

  it("wraps network failures as NETWORK_ERROR and forwards AbortSignal", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));

    await expect(apiFetch("/offline")).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      code: "NETWORK_ERROR",
    });

    const controller = new AbortController();
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));
    await apiFetch("/signal", { signal: controller.signal });

    expect(fetchMock.mock.calls[1]?.[1]?.signal).toBe(controller.signal);
  });

  it("normalizes API problem responses", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          type: "about:blank",
          title: "Forbidden",
          status: 403,
          detail: "Not allowed",
          code: "FORBIDDEN",
          details: { scope: "bots" },
        },
        403,
        { "x-request-id": "request-123" },
      ),
    );

    await expect(apiFetch("/problem")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      code: "FORBIDDEN",
      message: "Not allowed",
      details: { scope: "bots" },
      requestId: "request-123",
    });
  });
});
