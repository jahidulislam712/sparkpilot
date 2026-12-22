import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearApiSession } from "../lib/api-client";
import {
  changeOrganizationMemberRole,
  createOrganizationInvitation,
  fetchOrganizationInvitations,
  fetchOrganizationMembers,
  removeOrganizationMember,
  revokeOrganizationInvitation,
} from "../lib/member-api";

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

describe("organization member API helpers", () => {
  it("lists members and pending invitations", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [
            {
              userId: "u1",
              email: "ada@example.com",
              name: "Ada",
              role: "OWNER",
              joinedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          meta: { total: 1 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [
            {
              id: "i1",
              email: "grace@example.com",
              role: "AGENT",
              expiresAt: "2026-01-08T00:00:00.000Z",
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          meta: { total: 1 },
        }),
      );

    await fetchOrganizationMembers("org-a");
    await fetchOrganizationInvitations("org-a");

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/orgs/org-a/members",
    );
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/orgs/org-a/invitations",
    );
  });

  it("creates and revokes invitations", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          {
            id: "i1",
            email: "grace@example.com",
            role: "AGENT",
            expiresAt: "2026-01-08T00:00:00.000Z",
            createdAt: "2026-01-01T00:00:00.000Z",
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: "i1",
          email: "grace@example.com",
          role: "AGENT",
          expiresAt: "2026-01-08T00:00:00.000Z",
          createdAt: "2026-01-01T00:00:00.000Z",
        }),
      );

    await createOrganizationInvitation("org-a", {
      email: "grace@example.com",
      role: "AGENT",
    });
    await revokeOrganizationInvitation("org-a", "i1");

    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );
  });

  it("changes roles and removes members", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ userId: "u1", role: "ADMIN" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await changeOrganizationMemberRole("org-a", "u1", { role: "ADMIN" });
    await removeOrganizationMember("org-a", "u1");

    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ method: "PATCH", credentials: "include" }),
    );
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );
  });
});
