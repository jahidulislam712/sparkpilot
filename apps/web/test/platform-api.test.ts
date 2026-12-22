import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearApiSession } from "../lib/api-client";
import {
  disableAdminUser,
  fetchAdminAuditLogs,
  fetchAdminJobs,
  fetchAdminOrganization,
  fetchAdminOrganizations,
  fetchAdminUsers,
  restoreAdminOrganization,
  suspendAdminOrganization,
} from "../lib/platform-api";

process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:3100";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  clearApiSession();
});

describe("platform admin API helpers", () => {
  it("lists organizations and users with search and page parameters", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [],
          pagination: {
            mode: "page",
            page: 1,
            limit: 20,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [],
          pagination: {
            mode: "page",
            page: 2,
            limit: 20,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        }),
      );

    await fetchAdminOrganizations("acme", 1);
    await fetchAdminUsers("", 2);

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/admin/orgs?page=1&limit=20&search=acme",
    );
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/admin/users?page=2&limit=20",
    );
  });

  it("fetches detail and performs organization and user mutations", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          id: "org-1",
          name: "Acme",
          slug: "acme",
          status: "ACTIVE",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          deletedAt: null,
          members: [],
          plan: null,
          usage: [],
          jobsCount: 0,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: "org-1",
          name: "Acme",
          slug: "acme",
          status: "SUSPENDED",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          deletedAt: null,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: "org-1",
          name: "Acme",
          slug: "acme",
          status: "ACTIVE",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          deletedAt: null,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: "user-1",
          email: "ada@example.com",
          name: "Ada",
          platformRole: "USER",
          emailVerifiedAt: null,
          disabledAt: "2026-01-01T00:00:00.000Z",
          lastLoginAt: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        }),
      );

    await fetchAdminOrganization("org-1");
    await suspendAdminOrganization("org-1");
    await restoreAdminOrganization("org-1");
    await disableAdminUser("user-1");

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/admin/orgs/org-1",
    );
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ method: "POST" }));
    expect(fetchMock.mock.calls[2]?.[1]).toEqual(expect.objectContaining({ method: "POST" }));
    expect(fetchMock.mock.calls[3]?.[1]).toEqual(expect.objectContaining({ method: "POST" }));
  });

  it("loads audit logs and jobs", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [],
          pagination: {
            mode: "page",
            page: 1,
            limit: 20,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [],
          pagination: {
            mode: "page",
            page: 1,
            limit: 20,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        }),
      );

    await fetchAdminAuditLogs("suspend", 1);
    await fetchAdminJobs("failed", 1);

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/admin/audit-logs?");
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/admin/jobs?page=1&limit=20&search=failed",
    );
  });
});
