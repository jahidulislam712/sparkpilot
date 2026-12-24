import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearApiSession } from "../lib/api-client";
import {
  createOrganizationBot,
  deleteOrganizationBot,
  fetchOrganizationBot,
  fetchOrganizationBots,
  updateOrganizationBot,
} from "../lib/bot-api";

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

describe("organization bot API helpers", () => {
  it("lists, creates, updates, and deletes bots", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [],
          meta: { total: 0 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            id: "bot-1",
            organizationId: "org-a",
            name: "Support",
            publicKey: "public-key",
            systemPrompt: "",
            welcomeMessage: "Hi! How can I help?",
            theme: {},
            allowedDomains: [],
            enabledTools: [],
            embeddingModel: "fake",
            isActive: true,
            handoffEnabled: true,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
          200,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            id: "bot-1",
            organizationId: "org-a",
            name: "Support",
            publicKey: "public-key",
            systemPrompt: "",
            welcomeMessage: "Hi! How can I help?",
            theme: {},
            allowedDomains: [],
            enabledTools: [],
            embeddingModel: "fake",
            isActive: false,
            handoffEnabled: true,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-02T00:00:00.000Z",
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: "bot-1",
          organizationId: "org-a",
          name: "Support",
          publicKey: "public-key",
          systemPrompt: "",
          welcomeMessage: "Hi! How can I help?",
          theme: {},
          allowedDomains: [],
          enabledTools: [],
          embeddingModel: "fake",
          isActive: false,
          handoffEnabled: true,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-02T00:00:00.000Z",
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await fetchOrganizationBots("org-a");
    await fetchOrganizationBot("org-a", "bot-1");
    await createOrganizationBot("org-a", {
      name: "Support",
      allowedDomains: [],
      systemPrompt: "",
      welcomeMessage: "Hi! How can I help?",
      theme: {},
      enabledTools: [],
      isActive: true,
      handoffEnabled: true,
    });
    await updateOrganizationBot("org-a", "bot-1", { isActive: false });
    await deleteOrganizationBot("org-a", "bot-1");

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/orgs/org-a/bots",
    );
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      "http://127.0.0.1:3100/api/v1/orgs/org-a/bots/bot-1",
    );
    expect(fetchMock.mock.calls[2]?.[1]).toEqual(
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
    expect(fetchMock.mock.calls[3]?.[1]).toEqual(
      expect.objectContaining({ method: "PATCH", credentials: "include" }),
    );
    expect(fetchMock.mock.calls[4]?.[1]).toEqual(
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );
  });
});
