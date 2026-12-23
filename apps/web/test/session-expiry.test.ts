import { afterEach, describe, expect, it, vi } from "vitest";

import { createSessionExpiredHandler } from "../lib/session-expiry";
import { SESSION_MARKER_COOKIE, clearSessionMarker, setSessionMarker } from "../lib/session-marker";

afterEach(() => {
  clearSessionMarker();
});

describe("createSessionExpiredHandler", () => {
  it("clears the marker and redirects to login with the current path and query", () => {
    const router = { replace: vi.fn() };
    setSessionMarker();

    createSessionExpiredHandler(router, () => ({
      pathname: "/dashboard/bots",
      search: "?tab=1",
    }))();

    expect(document.cookie).not.toContain(SESSION_MARKER_COOKIE);
    expect(router.replace).toHaveBeenCalledWith("/login?next=%2Fdashboard%2Fbots%3Ftab%3D1");
  });

  it("preserves onboarding and dashboard destinations", () => {
    const router = { replace: vi.fn() };

    createSessionExpiredHandler(router, () => ({ pathname: "/onboarding", search: "" }))();
    expect(router.replace).toHaveBeenLastCalledWith("/login?next=%2Fonboarding");

    createSessionExpiredHandler(router, () => ({ pathname: "/dashboard", search: "" }))();
    expect(router.replace).toHaveBeenLastCalledWith("/login?next=%2Fdashboard");
  });

  it("does not redirect when already on the login page", () => {
    const router = { replace: vi.fn() };

    createSessionExpiredHandler(router, () => ({ pathname: "/login", search: "" }))();

    expect(router.replace).not.toHaveBeenCalled();
  });
});
