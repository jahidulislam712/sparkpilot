"use client";

import { clearSessionMarker, setSessionMarker } from "./session-marker";

export interface ApiProblem {
  status: number;
  code: string;
  detail: string;
  details: unknown;
  requestId?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly details: unknown;
  readonly requestId?: string;

  constructor(problem: ApiProblem) {
    super(problem.detail);
    this.name = "ApiError";
    this.status = problem.status;
    this.code = problem.code;
    this.detail = problem.detail;
    this.details = problem.details;
    if (problem.requestId !== undefined) {
      this.requestId = problem.requestId;
    }
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  accessToken?: string;
  skipAuthRefresh?: boolean;
  retriedAfterRefresh?: boolean;
  // For public pages where the visitor may be anonymous: a missing session is not an expired one.
  optionalSession?: boolean;
}

interface RefreshResult {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

const refreshableAuthErrors = new Set([
  "ACCESS_TOKEN_REQUIRED",
  "INVALID_ACCESS_TOKEN",
  "SESSION_REVOKED",
]);

let accessToken: string | undefined;
let refreshPromise: Promise<RefreshResult> | undefined;
let sessionExpirationNotified = false;
const sessionExpiredHandlers = new Set<() => void>();

export function setApiAccessToken(token: string | undefined): void {
  accessToken = token;
  if (token !== undefined) {
    sessionExpirationNotified = false;
    setSessionMarker();
  }
}

export function getApiAccessToken(): string | undefined {
  return accessToken;
}

export function clearApiSession(): void {
  accessToken = undefined;
  refreshPromise = undefined;
  clearSessionMarker();
}

// Deliberate sign-out: ends the session without firing the session-expired redirect.
export function endApiSession(): void {
  clearApiSession();
  sessionExpirationNotified = true;
}

export function registerSessionExpiredHandler(handler: () => void): () => void {
  sessionExpiredHandlers.add(handler);
  return () => sessionExpiredHandlers.delete(handler);
}

function notifySessionExpired(): void {
  if (sessionExpirationNotified) {
    return;
  }
  sessionExpirationNotified = true;
  for (const handler of sessionExpiredHandlers) {
    handler();
  }
}

function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  return configured ? `${configured}/api/v1` : "/api/v1";
}

function normalizeProblem(status: number, payload: unknown, requestId?: string): ApiProblem {
  const requestIdField =
    requestId !== undefined
      ? { requestId }
      : typeof payload === "object" &&
          payload !== null &&
          typeof (payload as Record<string, unknown>).requestId === "string"
        ? { requestId: (payload as Record<string, unknown>).requestId as string }
        : {};

  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;

    if (typeof record.code === "string" || typeof record.detail === "string") {
      return {
        status,
        code: typeof record.code === "string" ? record.code : "UNKNOWN_ERROR",
        detail:
          status >= 500
            ? "Something went wrong. Please try again."
            : typeof record.detail === "string"
              ? record.detail
              : typeof record.title === "string"
                ? record.title
                : "Request failed",
        details: record.details ?? null,
        ...requestIdField,
      };
    }
  }

  return {
    status,
    code: "UNKNOWN_ERROR",
    detail: "Request failed",
    details: null,
    ...requestIdField,
  };
}

async function readResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    return (await response.json()) as T;
  }

  return (await response.text()) as T;
}

function refreshAccessToken(): Promise<RefreshResult> {
  if (!refreshPromise) {
    const refresh = () =>
      apiFetch<RefreshResult>("/auth/refresh", {
        method: "POST",
        skipAuthRefresh: true,
      });

    // One refresh at a time across all tabs. Falls back to a direct call without Web Locks.
    const guarded =
      typeof navigator !== "undefined" && navigator.locks
        ? navigator.locks.request("sparkpilot_refresh", refresh)
        : refresh();

    refreshPromise = guarded
      .then((result) => {
        setApiAccessToken(result.accessToken);
        return result;
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearApiSession();
        }
        throw error;
      })

      .finally(() => {
        refreshPromise = undefined;
      });
  }

  return refreshPromise;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const {
    body,
    accessToken: requestAccessToken,
    skipAuthRefresh,
    retriedAfterRefresh,
    optionalSession,
    ...requestInit
  } = options;
  const token = requestAccessToken ?? accessToken;
  const headers = new Headers(requestInit.headers);

  if (body !== undefined) {
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
  }
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }

  const fetchOptions: RequestInit = {
    ...requestInit,
    headers,
    credentials: "include",
  };
  if (body !== undefined) {
    fetchOptions.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(
      `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`,
      fetchOptions,
    );
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }

    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      detail: "Network request failed",
      details: null,
    });
  }

  if (!response.ok) {
    const requestId = response.headers.get("x-request-id") ?? undefined;
    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    const problem = normalizeProblem(response.status, payload, requestId);
    const normalizedPath = path.split("?")[0]?.replace(/^\//, "");
    const isLoginRequest = normalizedPath === "auth/login";
    const canRefresh =
      response.status === 401 &&
      refreshableAuthErrors.has(problem.code) &&
      !skipAuthRefresh &&
      !isLoginRequest;

    if (canRefresh) {
      let refreshed: RefreshResult;
      try {
        refreshed = await refreshAccessToken();
      } catch (error) {
        // Decided per caller because concurrent requests share one refresh.
        if (
          !optionalSession &&
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          notifySessionExpired();
        }
        throw error;
      }
      return apiFetch<T>(path, {
        ...options,
        accessToken: refreshed.accessToken,
        skipAuthRefresh: true,
        retriedAfterRefresh: true,
      });
    }

    if (response.status === 401 && refreshableAuthErrors.has(problem.code) && retriedAfterRefresh) {
      clearApiSession();
      if (!optionalSession) {
        notifySessionExpired();
      }
    }

    throw new ApiError(problem);
  }

  return readResponse<T>(response);
}
