import { afterEach, describe, expect, it } from "vitest";

import {
  SESSION_MARKER_COOKIE,
  buildClearedSessionMarkerCookie,
  buildSessionMarkerCookie,
  clearSessionMarker,
  setSessionMarker,
} from "../lib/session-marker";

function hasMarker(): boolean {
  return document.cookie.split("; ").includes(`${SESSION_MARKER_COOKIE}=1`);
}

afterEach(() => {
  clearSessionMarker();
});

describe("session marker cookie", () => {
  it("is a site-wide, lax, 30-day cookie and only Secure on https", () => {
    expect(buildSessionMarkerCookie(false)).toBe(
      "sparkpilot_session=1; Path=/; Max-Age=2592000; SameSite=Lax",
    );
    expect(buildSessionMarkerCookie(true)).toBe(
      "sparkpilot_session=1; Path=/; Max-Age=2592000; SameSite=Lax; Secure",
    );
    expect(buildClearedSessionMarkerCookie(true)).toBe(
      "sparkpilot_session=; Path=/; Max-Age=0; SameSite=Lax; Secure",
    );
  });

  it("sets and clears the marker in the browser", () => {
    expect(hasMarker()).toBe(false);

    setSessionMarker();
    expect(hasMarker()).toBe(true);

    clearSessionMarker();
    expect(hasMarker()).toBe(false);
  });
});
