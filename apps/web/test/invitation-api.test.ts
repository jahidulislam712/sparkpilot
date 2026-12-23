import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearApiSession, getApiAccessToken } from "../lib/api-client";
import {
  acceptOrganizationInvitation,
  acceptOrganizationInvitationWithSignup,
  acceptMyInvitation,
  fetchMyInvitations,
  previewOrganizationInvitation,
} from "../lib/invitation-api";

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

afterEach(() => {
  clearApiSession();
  vi.unstubAllGlobals();
});

describe("invitation API client helpers", () => {
  it("previews and accepts invitations", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          organizationName: "Support",
          email: "agent@example.test",
          accountExists: true,
          role: "AGENT",
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ organizationId: "org-1", role: "AGENT" }));

    await expect(previewOrganizationInvitation({ token: "preview-token" })).resolves.toMatchObject({
      role: "AGENT",
    });
    await expect(acceptOrganizationInvitation({ token: "accept-token" })).resolves.toMatchObject({
      organizationId: "org-1",
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:3100/api/v1/orgs/invitations/preview",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("stores the access token after accepting with signup", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          organizationId: "org-1",
          role: "AGENT",
          user: { id: "user-1", email: "agent@example.test", name: "Agent" },
          accessToken: "signup-access-token",
          tokenType: "Bearer",
          expiresIn: 900,
        },
        201,
      ),
    );

    const result = await acceptOrganizationInvitationWithSignup({
      token: "signup-token",
      name: "Agent",
      password: "correct password",
    });

    expect(result.organizationId).toBe("org-1");
    expect(getApiAccessToken()).toBe("signup-access-token");
  });

  it("lists and accepts pending invitations", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [
            {
              id: "invitation-1",
              organizationId: "org-1",
              organizationName: "Support",
              role: "AGENT",
              expiresAt: "2026-12-16T00:00:00.000Z",
              createdAt: "2026-12-09T00:00:00.000Z",
            },
          ],
          meta: { total: 1 },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ organizationId: "org-1", role: "AGENT" }));

    await expect(fetchMyInvitations()).resolves.toMatchObject({ meta: { total: 1 } });
    await expect(acceptMyInvitation("invitation-1")).resolves.toMatchObject({
      organizationId: "org-1",
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:3100/api/v1/orgs/invitations/mine",
      expect.objectContaining({ method: "GET" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:3100/api/v1/orgs/invitations/invitation-1/accept",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("filters pending invitations to the requested organization", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [
          {
            id: "invitation-a",
            organizationId: "org-a",
            organizationName: "Org A",
            role: "AGENT",
            expiresAt: "2026-12-16T00:00:00.000Z",
            createdAt: "2026-12-09T00:00:00.000Z",
          },
          {
            id: "invitation-b",
            organizationId: "org-b",
            organizationName: "Org B",
            role: "AGENT",
            expiresAt: "2026-12-16T00:00:00.000Z",
            createdAt: "2026-12-09T00:00:00.000Z",
          },
        ],
        meta: { total: 2 },
      }),
    );

    await expect(fetchMyInvitations({ organizationId: "org-a" })).resolves.toEqual({
      data: [
        expect.objectContaining({
          id: "invitation-a",
          organizationId: "org-a",
        }),
      ],
      meta: { total: 1 },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:3100/api/v1/orgs/invitations/mine",
      expect.objectContaining({ method: "GET" }),
    );
  });
});
