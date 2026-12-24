import { MemberRole } from "@sparkpilot/shared";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DashboardPage from "../app/(dashboard)/dashboard/[orgId]/page";
import MembersPage from "../app/(dashboard)/dashboard/[orgId]/members/page";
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

describe("organization overview", () => {
  it("shows OWNER organization details and permission actions", async () => {
    nav.params = { orgId: "a" };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/orgs/a/members")) {
        return json({
          data: [
            {
              userId: "u1",
              email: "owner@example.com",
              name: "Owner",
              role: "OWNER",
              joinedAt: "2026-01-01",
            },
            {
              userId: "u2",
              email: "agent@example.com",
              name: "Agent",
              role: "AGENT",
              joinedAt: "2026-01-02",
            },
          ],
          meta: { total: 2 },
        });
      }
      return json({ data: [org("a", MemberRole.OWNER)], meta: { total: 1 } });
    });

    renderTree(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: "Org a" })).toBeInTheDocument();
    expect(screen.getByText("OWNER")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("2")).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Invite member" })).toHaveAttribute(
      "href",
      "/dashboard/a/members",
    );
    expect(screen.getByRole("link", { name: "Manage bots" })).toHaveAttribute(
      "href",
      "/dashboard/a/bots",
    );
  });

  it("shows AGENT inbox shortcut without member or bot write actions", async () => {
    nav.params = { orgId: "a" };
    fetchMock.mockImplementation(async () =>
      json({ data: [org("a", MemberRole.AGENT)], meta: { total: 1 } }),
    );

    renderTree(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: "Org a" })).toBeInTheDocument();
    expect(screen.getByText("AGENT")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open inbox" })).toHaveAttribute(
      "href",
      "/dashboard/a/inbox",
    );
    expect(screen.queryByRole("link", { name: "Invite member" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create bot" })).not.toBeInTheDocument();
  });

  it("shows VIEWER a read-only summary and no write actions", async () => {
    nav.params = { orgId: "a" };
    fetchMock.mockImplementation(async () =>
      json({ data: [org("a", MemberRole.VIEWER)], meta: { total: 1 } }),
    );

    renderTree(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: "Org a" })).toBeInTheDocument();
    expect(screen.getByText("VIEWER")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Read-only summary" })).toBeInTheDocument();
    expect(screen.getByText(/cannot change members or settings/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Invite member" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create bot" })).not.toBeInTheDocument();
  });
});

describe("organization list empty states", () => {
  it("offers an invite action when members are empty", async () => {
    nav.params = { orgId: "a" };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/orgs/a/members")) {
        return json({ data: [], meta: { total: 0 } });
      }
      if (url.endsWith("/orgs/a/invitations")) {
        return json({ data: [], meta: { total: 0 } });
      }
      return json({ data: [org("a", MemberRole.OWNER)], meta: { total: 1 } });
    });

    renderTree(<MembersPage />);

    expect(await screen.findByText("No teammates yet")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Invite your first teammate" }).length,
    ).toBeGreaterThan(0);
  });
});
