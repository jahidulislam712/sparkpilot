import { describe, expect, it } from "vitest";

import { buildLoginPath, extractTokenFromLocation, getSafeRedirectPath } from "../lib/auth-token";

describe("buildLoginPath", () => {
  it("encodes the destination path and query", () => {
    expect(buildLoginPath("/dashboard")).toBe("/login?next=%2Fdashboard");
    expect(buildLoginPath("/dashboard/bots?tab=1")).toBe(
      "/login?next=%2Fdashboard%2Fbots%3Ftab%3D1",
    );
  });

  it("produces a value the login page sanitizer accepts only for same-origin paths", () => {
    expect(getSafeRedirectPath(buildLoginPath("/dashboard/bots?tab=1").split("?")[1] ?? "")).toBe(
      "/dashboard/bots?tab=1",
    );
    expect(getSafeRedirectPath(buildLoginPath("//evil.com").split("?")[1] ?? "")).toBe(
      "/dashboard",
    );
  });
});

describe("extractTokenFromLocation", () => {
  it("extracts a token from the URL hash", () => {
    expect(extractTokenFromLocation("#token=abc%2B123%3D")).toBe("abc+123=");
  });

  it("ignores query-string tokens", () => {
    expect(extractTokenFromLocation("")).toBeNull();
    expect(extractTokenFromLocation("#other=1")).toBeNull();
  });

  it("returns null when the hash token is empty", () => {
    expect(extractTokenFromLocation("#token=%20%20")).toBeNull();
  });
});

describe("getSafeRedirectPath", () => {
  it("allows same-origin relative paths including search", () => {
    expect(getSafeRedirectPath("?next=/dashboard/bots")).toBe("/dashboard/bots");
    expect(getSafeRedirectPath("?next=/dashboard?tab=1")).toBe("/dashboard?tab=1");
    expect(getSafeRedirectPath("?next=/dashboard/members?page=2")).toBe(
      "/dashboard/members?page=2",
    );
  });

  it("rejects protocol-relative, external, and encoded open redirects", () => {
    expect(getSafeRedirectPath("?next=//evil.com")).toBe("/dashboard");
    expect(getSafeRedirectPath("?next=/\\evil.com")).toBe("/dashboard");
    expect(getSafeRedirectPath("?next=/%09/evil.com")).toBe("/dashboard");
    expect(getSafeRedirectPath("?next=https://evil.com")).toBe("/dashboard");
    expect(getSafeRedirectPath("?next=javascript:alert(1)")).toBe("/dashboard");
    expect(getSafeRedirectPath("")).toBe("/dashboard");
  });
});
