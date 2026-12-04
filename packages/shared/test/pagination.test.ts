import { describe, expect, it } from "vitest";

import { paginate, paginationSchema, registerSchema } from "../src/index.js";

describe("paginationSchema", () => {
  it("applies safe defaults and normalizes search", () => {
    expect(paginationSchema.parse({ search: "  invoice  " })).toEqual({
      page: undefined,
      limit: 20,
      cursor: undefined,
      sort: undefined,
      search: "invoice",
    });
  });

  it("accepts page and cursor modes but rejects mixed mode", () => {
    expect(paginationSchema.parse({ page: "2", limit: "25" })).toMatchObject({
      page: 2,
      limit: 25,
    });
    expect(paginationSchema.parse({ cursor: "opaque-token" })).toMatchObject({
      cursor: "opaque-token",
      limit: 20,
    });
    expect(() => paginationSchema.parse({ page: "2", cursor: "opaque-token" })).toThrow();
  });

  it("rejects unsafe limits, malformed sorting, and oversized search", () => {
    expect(() => paginationSchema.parse({ limit: "101" })).toThrow();
    expect(() => paginationSchema.parse({ sort: "name;DROP TABLE users" })).toThrow();
    expect(() => paginationSchema.parse({ search: "x".repeat(201) })).toThrow();
  });
});

describe("registerSchema", () => {
  it("normalizes email and trims names", () => {
    expect(
      registerSchema.parse({
        email: "  User@Example.com ",
        name: " Ada ",
        password: "correct horse battery",
        organizationName: " Acme ",
      }),
    ).toEqual({
      email: "user@example.com",
      name: "Ada",
      password: "correct horse battery",
      organizationName: "Acme",
    });
  });

  it("rejects short passwords and unexpected input fields", () => {
    expect(() =>
      registerSchema.parse({
        email: "user@example.com",
        name: "Ada",
        password: "short",
        organizationName: "Acme",
      }),
    ).toThrow();
    expect(() =>
      registerSchema.parse({
        email: "user@example.com",
        name: "Ada",
        password: "correct horse battery",
        organizationName: "Acme",
        platformRole: "PLATFORM_ADMIN",
      }),
    ).toThrow();
  });
});

describe("paginate", () => {
  it("builds page metadata from database rows and total count", () => {
    const params = paginationSchema.parse({ page: "2", limit: "2" });
    const result = paginate(["c", "d"], params, { total: 5 });

    expect(result).toEqual({
      data: ["c", "d"],
      pagination: {
        mode: "page",
        page: 2,
        limit: 2,
        total: 5,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      },
    });
  });

  it("uses the extra cursor row to report and build next cursor", () => {
    const params = paginationSchema.parse({ cursor: "after-a", limit: "2" });
    const result = paginate([{ id: "b" }, { id: "c" }, { id: "d" }], params, {
      cursorFor: (item) => item.id,
    });

    expect(result).toEqual({
      data: [{ id: "b" }, { id: "c" }],
      pagination: {
        mode: "cursor",
        limit: 2,
        cursor: "after-a",
        nextCursor: "c",
        hasMore: true,
      },
    });
  });
});
