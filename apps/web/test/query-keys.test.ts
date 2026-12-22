import { describe, expect, it } from "vitest";

import { queryKeys } from "../lib/query-keys";

// These keys represent user or platform-wide data, not a single tenant.
const nonTenant = new Set(["auth", "memberships", "platform"]);

function collectKeyFactories(
  node: object,
  path: string[] = [],
): { path: string; factory: (...args: string[]) => readonly unknown[] }[] {
  return Object.entries(node).flatMap(([name, value]) => {
    if (path.length === 0 && nonTenant.has(name)) {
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

  it("keeps global platform lists separate by resource and filters", () => {
    const filters = { search: "acme", page: 1 };
    const keys = [
      queryKeys.platform.organizations.list(filters),
      queryKeys.platform.users.list(filters),
      queryKeys.platform.auditLogs.list(filters),
      queryKeys.platform.jobs.list(filters),
    ];

    expect(keys.every((key) => key[0] === "platform")).toBe(true);
    expect(new Set(keys.map((key) => JSON.stringify(key))).size).toBe(keys.length);
    expect(queryKeys.platform.organizations.list(filters)).not.toEqual(
      queryKeys.platform.organizations.list({ ...filters, page: 2 }),
    );
    expect(queryKeys.platform.organizations.list(filters)).not.toEqual(
      queryKeys.platform.organizations.list({ ...filters, search: "other" }),
    );
  });

  it("keeps platform organization details distinct and covered by the invalidation prefix", () => {
    const root = queryKeys.platform.organizations.all();
    const list = queryKeys.platform.organizations.list({ search: "", page: 1 });
    const detail = queryKeys.platform.organizations.detail("org-a");

    expect(detail).not.toEqual(queryKeys.platform.organizations.detail("org-b"));
    expect(detail).not.toEqual(list);
    expect(list.slice(0, root.length)).toEqual(root);
    expect(detail.slice(0, root.length)).toEqual(root);
  });
});
