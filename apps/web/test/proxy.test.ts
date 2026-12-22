// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { config, proxy } from "../proxy";
import { getSafeRedirectPath } from "../lib/auth-token";

function request(path: string, cookie?: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

describe("proxy", () => {
  it("only runs on dashboard routes", () => {
    expect(config.matcher).toEqual(["/dashboard/:path*"]);
  });

  it("redirects to login with the encoded path and query when the marker is missing", () => {
    const response = proxy(request("/dashboard/bots?tab=1&q=a b"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fdashboard%2Fbots%3Ftab%3D1%26q%3Da%2520b",
    );
  });

  it("redirects the dashboard root to /login?next=%2Fdashboard", () => {
    const response = proxy(request("/dashboard"));

    expect(response.headers.get("location")).toBe("http://localhost:3000/login?next=%2Fdashboard");
  });

  it("treats an empty marker as missing and ignores the refresh cookie", () => {
    expect(proxy(request("/dashboard", "sparkpilot_session=")).status).toBe(307);
    expect(proxy(request("/dashboard", "sparkpilot_refresh=token")).status).toBe(307);
  });

  it("continues when the marker is present", () => {
    const response = proxy(request("/dashboard/members", "sparkpilot_session=1"));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("round-trips the redirect target through the login page sanitizer", () => {
    const location = new URL(proxy(request("/dashboard/bots?tab=1")).headers.get("location") ?? "");

    expect(getSafeRedirectPath(location.search)).toBe("/dashboard/bots?tab=1");
  });
});
