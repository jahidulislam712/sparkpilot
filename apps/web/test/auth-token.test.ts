import { describe, expect, it } from "vitest";

import { extractTokenFromLocation, getSafeRedirectPath } from "../lib/auth-token";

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
