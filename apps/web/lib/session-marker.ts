// Non-secret, JS-readable hint that this browser has a session. The refresh token itself is an
// httpOnly cookie scoped to /api/v1/auth, which the Next proxy and Server Components never
// receive. Presence of this marker only drives optimistic redirects; the API enforces auth.
export const SESSION_MARKER_COOKIE = "sparkpilot_session";

const SESSION_MARKER_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export function buildSessionMarkerCookie(secure: boolean): string {
  return [
    `${SESSION_MARKER_COOKIE}=1`,
    "Path=/",
    `Max-Age=${SESSION_MARKER_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function buildClearedSessionMarkerCookie(secure: boolean): string {
  return [
    `${SESSION_MARKER_COOKIE}=`,
    "Path=/",
    "Max-Age=0",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

function isSecureContext(): boolean {
  return window.location.protocol === "https:";
}

export function setSessionMarker(): void {
  if (typeof document === "undefined") {
    return;
  }
  document.cookie = buildSessionMarkerCookie(isSecureContext());
}

export function clearSessionMarker(): void {
  if (typeof document === "undefined") {
    return;
  }
  document.cookie = buildClearedSessionMarkerCookie(isSecureContext());
}
