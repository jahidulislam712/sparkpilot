import type { OrganizationMembershipResource } from "@sparkpilot/shared";
import { describe, expect, it } from "vitest";

import { orgPath, switchOrgPath } from "../lib/org-paths";
import { findOrganization, resolveLandingOrganization } from "../lib/org-resolution";

const a: OrganizationMembershipResource = { id: "a", name: "A", slug: "a", role: "OWNER" };
const b: OrganizationMembershipResource = { id: "b", name: "B", slug: "b", role: "VIEWER" };

describe("resolveLandingOrganization (the /dashboard redirect rules)", () => {
  it("prefers the last used organization while the user is still a member", () => {
    expect(resolveLandingOrganization([a, b], "b")).toBe(b);
  });

  it("falls back to the first membership for a missing or stale last used id", () => {
    expect(resolveLandingOrganization([a, b], null)).toBe(a);
    expect(resolveLandingOrganization([a, b], "removed-org")).toBe(a);
  });

  it("returns null without memberships so the onboarding state is shown", () => {
    expect(resolveLandingOrganization([], "a")).toBeNull();
  });
});

describe("findOrganization", () => {
  it("only matches memberships", () => {
    expect(findOrganization([a, b], "b")).toBe(b);
    expect(findOrganization([a, b], "someone-elses")).toBeNull();
  });
});

describe("orgPath", () => {
  it("builds organization routes and encodes the id", () => {
    expect(orgPath("a")).toBe("/dashboard/a");
    expect(orgPath("a", "/bots")).toBe("/dashboard/a/bots");
    expect(orgPath("a/../b")).toBe("/dashboard/a%2F..%2Fb");
  });
});

describe("switchOrgPath", () => {
  it("keeps the current section under the chosen organization", () => {
    expect(switchOrgPath("/dashboard/a/members", "a", "b")).toBe("/dashboard/b/members");
    expect(switchOrgPath("/dashboard/a/members/", "a", "b")).toBe("/dashboard/b/members");
  });

  it("keeps the first section while dropping resource paths and query strings", () => {
    expect(switchOrgPath("/dashboard/a/bots/bot-1?tab=details", "a", "b")).toBe(
      "/dashboard/b/bots",
    );
    expect(switchOrgPath("/dashboard/a/bots?tab=details", "a", "b")).toBe("/dashboard/b/bots");
    expect(switchOrgPath("/dashboard/a?tab=details", "a", "b")).toBe("/dashboard/b");
  });

  it("falls back to the organization home for the home page and other routes", () => {
    expect(switchOrgPath("/dashboard/a", "a", "b")).toBe("/dashboard/b");
    expect(switchOrgPath("/dashboard", null, "b")).toBe("/dashboard/b");
    expect(switchOrgPath("/dashboard/other/members", "a", "b")).toBe("/dashboard/b");
  });
});
