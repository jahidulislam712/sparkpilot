import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearApiSession, setApiAccessToken } from "../lib/api-client";
import { SESSION_MARKER_COOKIE } from "../lib/session-marker";
import { useSession } from "../lib/use-session";
import { createTestQueryClient } from "./test-utils";

process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:3100";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

const fetchMock = vi.fn<typeof fetch>();
const user = { id: "u1", email: "ada@example.com", name: "Ada Lovelace" };

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function hasMarker(): boolean {
  return document.cookie.includes(SESSION_MARKER_COOKIE);
}

function renderSession() {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useSession(), { wrapper }) };
}

beforeEach(() => {
  replace.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setApiAccessToken("access-token");
});

afterEach(() => {
  clearApiSession();
  vi.unstubAllGlobals();
});

describe("useSession", () => {
  it("loads the profile from /auth/me", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(user));

    const { result } = renderSession();
    expect(result.current.status).toBe("loading");

    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.user).toEqual(user);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://127.0.0.1:3100/api/v1/auth/me");
  });

  it("signs out: revokes the session, clears the marker and cache, and redirects to login", async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).endsWith("/auth/logout")
        ? new Response(null, { status: 204 })
        : jsonResponse(user),
    );

    const { result, queryClient } = renderSession();
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(hasMarker()).toBe(true);

    act(() => result.current.signOut());

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) => String(input).endsWith("/auth/logout") && init?.method === "POST",
      ),
    ).toBe(true);
    expect(hasMarker()).toBe(false);
    expect(result.current.status).toBe("unauthenticated");
    expect(
      fetchMock.mock.calls.filter(([input]) => String(input).endsWith("/auth/me")),
    ).toHaveLength(1);
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .every((query) => query.state.data === undefined),
    ).toBe(true);
  });

  it("still ends the local session when the logout request fails", async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith("/auth/logout")) {
        throw new TypeError("fetch failed");
      }
      return jsonResponse(user);
    });

    const { result } = renderSession();
    await waitFor(() => expect(result.current.status).toBe("authenticated"));

    act(() => result.current.signOut());

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(hasMarker()).toBe(false);
  });
});
