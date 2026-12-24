import { MemberRole } from "@sparkpilot/shared";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import BotsPage from "../app/(dashboard)/dashboard/[orgId]/bots/page";
import BotSettingsPage from "../app/(dashboard)/dashboard/[orgId]/bots/[botId]/page";
import { clearApiSession, setApiAccessToken } from "../lib/api-client";
import { clearLastUsedOrgId } from "../lib/last-used-org";
import { nav, resetNavigation } from "./navigation-mock";
import { fetchMock, json, org, renderTree } from "./org-test-utils";

vi.mock("next/navigation", async () => (await import("./navigation-mock")).navigationModule());
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const supportBot = {
  id: "bot-1",
  organizationId: "a",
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
};

beforeEach(() => {
  fetchMock.mockReset();
  resetNavigation();
  clearLastUsedOrgId();
  vi.stubGlobal("fetch", fetchMock);
  setApiAccessToken("access-token");
});

afterEach(() => {
  clearApiSession();
  clearLastUsedOrgId();
  vi.unstubAllGlobals();
});

describe("bots page", () => {
  it("shows live settings preview and install snippet", async () => {
    const user = userEvent.setup();
    nav.params = { orgId: "a", botId: "bot-1" };
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/orgs/a/bots/bot-1") && init?.method === "PATCH") {
        return json({ ...supportBot, welcomeMessage: "Hello from Support" });
      }
      if (url.endsWith("/orgs/a/bots/bot-1")) {
        return json(supportBot);
      }
      if (url.endsWith("/orgs/a/bots")) {
        return json({ data: [supportBot], meta: { total: 1 } });
      }
      return json({ data: [org("a", MemberRole.OWNER)], meta: { total: 1 } });
    });

    renderTree(<BotSettingsPage />);

    await user.clear(await screen.findByLabelText("Welcome message"));
    await user.type(screen.getByLabelText("Welcome message"), "Hello from Support");
    expect(screen.getByText("Hello from Support")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Install" }));
    expect(screen.getByText(/widget\.js/)).toBeInTheDocument();
    expect(screen.getByText(/data-bot-id="bot-1"/)).toBeInTheDocument();
  });

  it("creates and deletes a bot", async () => {
    const user = userEvent.setup();
    let bots = [] as (typeof supportBot)[];
    nav.params = { orgId: "a" };
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/orgs/a") || url.endsWith("/orgs/a/memberships")) {
        return json({ data: [org("a", MemberRole.OWNER)], meta: { total: 1 } });
      }
      if (url.endsWith("/orgs/a/bots") && init?.method === "POST") {
        bots = [supportBot];
        return json(supportBot, 201);
      }
      if (url.endsWith("/orgs/a/bots/bot-1") && init?.method === "DELETE") {
        bots = [];
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/orgs/a/bots")) {
        return json({ data: bots, meta: { total: bots.length } });
      }
      return json({ data: [org("a", MemberRole.OWNER)], meta: { total: 1 } });
    });

    renderTree(<BotsPage />);

    expect(await screen.findByText("No bots yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create bot" }));
    await user.type(screen.getByLabelText("Name"), "Support");
    const createButtons = screen.getAllByRole("button", { name: "Create bot" });
    await user.click(createButtons[createButtons.length - 1] as HTMLElement);

    expect(await screen.findByText("Support")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const deleteButtons = await screen.findAllByRole("button", { name: "Delete" });
    await user.click(deleteButtons[deleteButtons.length - 1] as HTMLElement);

    await waitFor(() => expect(screen.getByText("No bots yet")).toBeInTheDocument());
  });

  it("rolls back an optimistic status toggle after failure", async () => {
    const user = userEvent.setup();
    nav.params = { orgId: "a" };
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/orgs/a/bots/bot-1") && init?.method === "PATCH") {
        return json(
          {
            status: 500,
            code: "INTERNAL_ERROR",
            detail: "Request failed",
          },
          500,
        );
      }
      if (url.endsWith("/orgs/a/bots")) {
        return json({ data: [supportBot], meta: { total: 1 } });
      }
      return json({ data: [org("a", MemberRole.OWNER)], meta: { total: 1 } });
    });

    renderTree(<BotsPage />);

    const toggle = await screen.findByRole("switch", { name: "Toggle Support" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
  });
});
