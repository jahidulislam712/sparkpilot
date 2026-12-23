import { Permission } from "@sparkpilot/shared";
import { useQuery } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DashboardNav } from "../components/dashboard/dashboard-nav";
import { Can, useOrg } from "../components/org/org-provider";
import { OrgRouteGate } from "../components/org/org-route-gate";
import { apiFetch, clearApiSession, setApiAccessToken } from "../lib/api-client";
import { clearLastUsedOrgId, getLastUsedOrgId } from "../lib/last-used-org";
import { queryKeys } from "../lib/query-keys";
import { nav, resetNavigation } from "./navigation-mock";
import { createClient, fetchMock, json, org, renderTree, respondWith } from "./org-test-utils";

vi.mock("next/navigation", async () => (await import("./navigation-mock")).navigationModule());
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function Probe() {
  const { status, role, organization } = useOrg();
  return (
    <p data-testid="probe">
      {status}|{role ?? "none"}|{organization?.id ?? "none"}
    </p>
  );
}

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

describe("OrgProvider and useOrg", () => {
  it("takes the organization from the URL and resolves its role from the memberships", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);
    nav.params = { orgId: "b" };

    renderTree(<Probe />);
    expect(screen.getByTestId("probe")).toHaveTextContent("loading|none|none");

    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("ready|VIEWER|b"));
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://127.0.0.1:3100/api/v1/orgs");
  });

  it("has no active organization outside an organization route", async () => {
    respondWith([org("a", "OWNER")]);

    renderTree(<Probe />);

    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("ready|none|none"));
  });

  it("renders not-found for an organization the user is not a member of", async () => {
    respondWith([org("a", "OWNER")]);
    nav.params = { orgId: "someone-elses-org" };

    renderTree(
      <OrgRouteGate>
        <Probe />
      </OrgRouteGate>,
    );

    expect(await screen.findByText("404 not found")).toBeInTheDocument();
    expect(screen.queryByTestId("probe")).not.toBeInTheDocument();
  });

  it("confirms an organization missing from a cached list before returning not-found", async () => {
    const queryClient = createClient();
    queryClient.setQueryData(queryKeys.memberships.mine(), {
      data: [org("a", "OWNER")],
      meta: { total: 1 },
    });

    respondWith([org("a", "OWNER"), org("joined-just-now", "AGENT")]);
    nav.params = { orgId: "joined-just-now" };

    renderTree(<Probe />, queryClient);

    await waitFor(() =>
      expect(screen.getByTestId("probe")).toHaveTextContent("ready|AGENT|joined-just-now"),
    );
    expect(screen.queryByText("404 not found")).not.toBeInTheDocument();
  });

  it("stores the confirmed organization on a direct visit", async () => {
    respondWith([org("a", "OWNER")]);
    nav.params = { orgId: "a" };

    renderTree(<Probe />);

    await waitFor(() => expect(getLastUsedOrgId()).toBe("a"));
  });

  it("waits for a fresh successful list before showing not-found", async () => {
    const queryClient = createClient();
    queryClient.setQueryData(queryKeys.memberships.mine(), {
      data: [org("a", "OWNER")],
      meta: { total: 1 },
    });
    nav.params = { orgId: "unknown" };
    let finishFetch: (response: Response) => void = () => {
      throw new Error("Fetch has not started");
    };
    fetchMock.mockResolvedValue(
      json({ status: 404, code: "ORGANIZATION_NOT_FOUND", detail: "Not found" }, 404),
    );
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (finishFetch = resolve)),
    );

    renderTree(
      <>
        <Probe />
        <OrgRouteGate>
          <p>Private organization content</p>
        </OrgRouteGate>
      </>,
      queryClient,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("probe")).toHaveTextContent("loading|none|none");
    expect(screen.queryByText("404 not found")).not.toBeInTheDocument();
    expect(screen.queryByText("Private organization content")).not.toBeInTheDocument();
    finishFetch(json({ data: [org("a", "OWNER")], meta: { total: 1 } }));
    expect(await screen.findByText("404 not found")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:3100/api/v1/orgs/unknown",
      expect.anything(),
    );
  });

  it("shows an error instead of not-found when confirming cached memberships fails", async () => {
    const queryClient = createClient();
    queryClient.setQueryData(queryKeys.memberships.mine(), {
      data: [org("a", "OWNER")],
      meta: { total: 1 },
    });
    nav.params = { orgId: "unknown" };
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    renderTree(
      <>
        <Probe />
        <OrgRouteGate>
          <p>Private organization content</p>
        </OrgRouteGate>
      </>,
      queryClient,
    );

    expect(screen.getByTestId("probe")).not.toHaveTextContent("ready|none|none");
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByTestId("probe")).toHaveTextContent("error|none|none");
    expect(screen.queryByText("404 not found")).not.toBeInTheDocument();
    expect(screen.queryByText("Private organization content")).not.toBeInTheDocument();

    respondWith([org("a", "OWNER")]);
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("404 not found")).toBeInTheDocument();
  });

  it("shows the suspended organization page for a known suspended id", async () => {
    nav.params = { orgId: "suspended" };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/orgs/suspended")) {
        return json(
          {
            status: 403,
            code: "ORGANIZATION_SUSPENDED",
            detail: "This organization is suspended",
          },
          403,
        );
      }
      return json({ data: [], meta: { total: 0 } });
    });

    renderTree(
      <OrgRouteGate supportEmail="help@example.test">
        <p>Private organization content</p>
      </OrgRouteGate>,
    );

    expect(
      await screen.findByRole("heading", { name: "Organization suspended" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "help@example.test" })).toHaveAttribute(
      "href",
      "mailto:help@example.test",
    );
    expect(screen.queryByText("Private organization content")).not.toBeInTheDocument();
  });

  it("reports empty and error states", async () => {
    respondWith([]);
    const empty = renderTree(<Probe />);
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("empty|none|none"));
    empty.unmount();

    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    renderTree(<Probe />);
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("error|none|none"));
  });

  it("throws outside the provider", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow("useOrg must be used within an OrgProvider");
    error.mockRestore();
  });
});

describe("<Can>", () => {
  const writePermissions = Object.values(Permission).filter((p) => !p.endsWith(":read"));

  function CanAll() {
    return (
      <>
        {Object.values(Permission).map((permission) => (
          <Can key={permission} permission={permission}>
            <span data-testid="allowed">{permission}</span>
          </Can>
        ))}
      </>
    );
  }

  function allowed(): string[] {
    return screen.queryAllByTestId("allowed").map((element) => element.textContent ?? "");
  }

  it("shows a VIEWER only read permissions and no write action", async () => {
    respondWith([org("a", "VIEWER")]);
    nav.params = { orgId: "a" };
    renderTree(<CanAll />);

    await waitFor(() => expect(allowed().length).toBeGreaterThan(0));
    expect(allowed().every((permission) => permission.endsWith(":read"))).toBe(true);
    for (const permission of writePermissions) {
      expect(allowed()).not.toContain(permission);
    }
  });

  it("uses the role of the organization in the URL, not of another membership", async () => {
    respondWith([org("owned", "OWNER"), org("viewed", "VIEWER")]);
    nav.params = { orgId: "viewed" };
    renderTree(<CanAll />);

    await waitFor(() => expect(allowed().length).toBeGreaterThan(0));
    expect(allowed()).not.toContain(Permission.BOTS_CREATE);
  });

  it("follows the shared matrix for other roles", async () => {
    respondWith([org("a", "AGENT")]);
    nav.params = { orgId: "a" };
    const agent = renderTree(<CanAll />);
    await waitFor(() => expect(allowed()).toContain(Permission.TICKETS_UPDATE));
    expect(allowed()).not.toContain(Permission.BOTS_CREATE);
    expect(allowed()).not.toContain(Permission.MEMBERS_INVITE);
    agent.unmount();

    respondWith([org("a", "OWNER")]);
    renderTree(<CanAll />);
    await waitFor(() => expect(allowed()).toHaveLength(Object.values(Permission).length));
  });

  it("denies by default and renders the fallback while the role is unknown", () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    nav.params = { orgId: "a" };
    renderTree(
      <Can permission={Permission.BOTS_CREATE} fallback={<span>no access</span>}>
        <span>create bot</span>
      </Can>,
    );

    expect(screen.getByText("no access")).toBeInTheDocument();
    expect(screen.queryByText("create bot")).not.toBeInTheDocument();
  });
});

describe("inside /dashboard/[orgId]", () => {
  it("renders Forbidden when a VIEWER opens a write URL directly", async () => {
    respondWith([org("a", "VIEWER")]);
    nav.params = { orgId: "a" };
    nav.pathname = "/dashboard/a/settings";

    renderTree(
      <OrgRouteGate>
        <p>Organization settings</p>
      </OrgRouteGate>,
    );

    expect(await screen.findByRole("heading", { name: "Forbidden" })).toBeInTheDocument();
    expect(screen.queryByText("Organization settings")).not.toBeInTheDocument();
  });

  it("shows a VIEWER read-only navigation with links under the active organization", async () => {
    respondWith([org("a", "VIEWER")]);
    nav.params = { orgId: "a" };
    renderTree(
      <OrgRouteGate>
        <DashboardNav />
      </OrgRouteGate>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Loading organization...");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole("link", { name: "Bots" })).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/dashboard/a");
    expect(screen.getByRole("link", { name: "Bots" })).toHaveAttribute("href", "/dashboard/a/bots");
    expect(screen.getByRole("link", { name: "Inbox" })).toHaveAttribute(
      "href",
      "/dashboard/a/inbox",
    );
    expect(screen.queryByRole("link", { name: "Members" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("shows every entry to an ADMIN", async () => {
    respondWith([org("a", "ADMIN")]);
    nav.params = { orgId: "a" };
    renderTree(<DashboardNav />);

    await waitFor(() => expect(screen.getByRole("link", { name: "Members" })).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/dashboard/a/settings",
    );
  });

  it("renders no navigation outside an organization route", async () => {
    respondWith([org("a", "ADMIN")]);
    renderTree(<DashboardNav />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});

describe("tenant cache isolation", () => {
  const seen: { orgId: string; data: string | undefined }[] = [];

  function Bots() {
    const { organization } = useOrg();
    const orgId = organization?.id ?? "none";
    const bots = useQuery({
      queryKey: queryKeys.bots.list(orgId),
      queryFn: () => apiFetch<{ owner: string }>(`/orgs/${orgId}/bots`),
      enabled: organization !== null,
      staleTime: 60_000,
    });
    seen.push({ orgId, data: bots.data?.owner });
    return <p data-testid="bots">{bots.data?.owner ?? "none"}</p>;
  }

  function botRequests(orgId: string): number {
    return fetchMock.mock.calls.filter(([url]) => String(url).endsWith(`/orgs/${orgId}/bots`))
      .length;
  }

  it("never serves one organization's cached data to another", async () => {
    seen.length = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const match = url.match(/\/orgs\/([^/]+)\/bots$/);
      return match
        ? json({ owner: match[1] })
        : json({ data: [org("a", "OWNER"), org("b", "OWNER")], meta: { total: 2 } });
    });
    nav.params = { orgId: "a" };

    const { rerenderTree } = renderTree(<Bots />);
    await waitFor(() => expect(screen.getByTestId("bots")).toHaveTextContent("a"));

    nav.params = { orgId: "b" };
    rerenderTree();
    await waitFor(() => expect(screen.getByTestId("bots")).toHaveTextContent("b"));

    expect(botRequests("b")).toBe(1);
    expect(seen.length).toBeGreaterThan(2);
    for (const entry of seen) {
      expect(entry.data === undefined || entry.data === entry.orgId).toBe(true);
    }

    // Going back reuses the organization's own cache entry instead of refetching.
    nav.params = { orgId: "a" };
    rerenderTree();
    await waitFor(() => expect(screen.getByTestId("bots")).toHaveTextContent("a"));
    expect(botRequests("a")).toBe(1);
  });
});
