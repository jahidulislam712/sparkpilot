import { describe, expect, it } from "vitest";

import { queryKeys } from "../lib/query-keys";

// Keys that are not tenant data: they belong to the user, not to one organization.
const userScoped = new Set(["auth", "memberships"]);

function collectKeyFactories(
  node: object,
  path: string[] = [],
): { path: string; factory: (...args: string[]) => readonly unknown[] }[] {
  return Object.entries(node).flatMap(([name, value]) => {
    if (path.length === 0 && userScoped.has(name)) {
      return [];
    }
    if (typeof value === "function") {
      return [{ path: [...path, name].join("."), factory: value }];
    }
    return typeof value === "object" && value !== null
      ? collectKeyFactories(value, [...path, name])
      : [];
  });
}

describe("queryKeys", () => {
  const factories = collectKeyFactories(queryKeys).filter(({ path }) => path !== "tenant");

  it("finds the tenant factories", () => {
    expect(factories.map(({ path }) => path)).toEqual(
      expect.arrayContaining(["organizations.detail", "bots.list", "bots.detail", "members.list"]),
    );
  });

  it.each(factories)("scopes $path to the organization id", ({ factory }) => {
    expect(factory("org-a", "id-1").slice(0, 2)).toEqual(["org", "org-a"]);
  });

  it.each(factories)("never produces the same key for two organizations ($path)", ({ factory }) => {
    expect(factory("org-a", "id-1")).not.toEqual(factory("org-b", "id-1"));
  });

  it("lets one organization's cache be matched by its root key only", () => {
    const root = queryKeys.tenant("org-a");
    const startsWithRoot = (key: readonly unknown[]) => root.every((part, i) => key[i] === part);

    expect(startsWithRoot(queryKeys.bots.list("org-a"))).toBe(true);
    expect(startsWithRoot(queryKeys.bots.list("org-b"))).toBe(false);
  });
});
