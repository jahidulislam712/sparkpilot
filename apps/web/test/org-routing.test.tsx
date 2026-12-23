import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OrgSwitcher } from "../components/org/org-switcher";
import DashboardLandingPage from "../app/(dashboard)/dashboard/page";
import OnboardingPage from "../app/onboarding/page";
import { clearApiSession, setApiAccessToken } from "../lib/api-client";
import { clearLastUsedOrgId, getLastUsedOrgId, setLastUsedOrgId } from "../lib/last-used-org";
import { queryKeys } from "../lib/query-keys";
import { nav, resetNavigation } from "./navigation-mock";
import { createClient, fetchMock, org, renderTree, respondWith } from "./org-test-utils";

vi.mock("next/navigation", async () => (await import("./navigation-mock")).navigationModule());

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

describe("/dashboard redirect page", () => {
  it("redirects to the last used organization while the user is still a member", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);
    setLastUsedOrgId("b");

    renderTree(<DashboardLandingPage />);

    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/dashboard/b"));
    expect(nav.replace).toHaveBeenCalledTimes(1);
  });

  it("redirects to the first membership when the last used organization is stale or unset", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);
    setLastUsedOrgId("org-user-left");

    const stale = renderTree(<DashboardLandingPage />);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/dashboard/a"));
    stale.unmount();

    nav.replace.mockReset();
    clearLastUsedOrgId();
    renderTree(<DashboardLandingPage />);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/dashboard/a"));
  });

  it("redirects to onboarding when the user has no organization", async () => {
    respondWith([]);
    const queryClient = createClient();
    queryClient.setQueryData(queryKeys.auth.profile(), {
      id: "user-1",
      email: "user@example.test",
      name: "User",
      platformRole: "USER",
    });

    renderTree(<DashboardLandingPage />, queryClient);

    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/onboarding"));
  });

  it("redirects platform admins without memberships to the admin console", async () => {
    respondWith([]);
    const queryClient = createClient();
    queryClient.setQueryData(queryKeys.auth.profile(), {
      id: "admin-1",
      email: "admin@example.test",
      name: "Admin",
      platformRole: "PLATFORM_ADMIN",
    });

    renderTree(<DashboardLandingPage />, queryClient);

    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/admin"));
    expect(nav.replace).not.toHaveBeenCalledWith("/onboarding");
  });

  it("offers a retry when memberships cannot be loaded", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    renderTree(<DashboardLandingPage />);

    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("/onboarding organization state", () => {
  it("explains when the user has no organizations", async () => {
    respondWith([]);

    renderTree(<OnboardingPage />);

    expect(await screen.findByText("No organization")).toBeInTheDocument();
    expect(screen.getByText(/not a member of any organization/)).toBeInTheDocument();
  });

  it("does not claim existing members have no organizations", () => {
    const queryClient = createClient();
    queryClient.setQueryData(queryKeys.memberships.mine(), {
      data: [org("a", "OWNER")],
      meta: { total: 1 },
    });

    renderTree(<OnboardingPage />, queryClient);

    expect(screen.queryByText("No organization")).not.toBeInTheDocument();
    expect(screen.queryByText(/not a member of any organization/)).not.toBeInTheDocument();
  });

  it("offers a retry instead of showing an empty state when membership loading fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    renderTree(<OnboardingPage />);

    const membershipError = await screen.findByText("We could not load your organizations.");
    const membershipAlert = membershipError.closest('[role="alert"]');
    expect(membershipAlert).not.toBeNull();
    const retryButton = within(membershipAlert as HTMLElement).getByRole("button", {
      name: "Retry",
    });
    expect(retryButton).toBeInTheDocument();
    expect(screen.queryByText("No organization")).not.toBeInTheDocument();
  });
});

describe("OrgSwitcher", () => {
  async function openAndChoose(name: RegExp) {
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Switch organization" }));
    await user.click(await screen.findByRole("menuitem", { name }));
  }

  it("keeps the current section under the chosen organization and remembers the choice", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);
    nav.params = { orgId: "a" };
    nav.pathname = "/dashboard/a/members";

    renderTree(<OrgSwitcher />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Switch organization" })).toHaveTextContent(
        "Org a",
      ),
    );
    await openAndChoose(/Org b/);

    expect(nav.push).toHaveBeenCalledWith("/dashboard/b/members");
    expect(getLastUsedOrgId()).toBe("b");
  });

  it("keeps the section for resource pages", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);
    nav.params = { orgId: "a" };
    nav.pathname = "/dashboard/a/bots/bot-1";

    renderTree(<OrgSwitcher />);
    await openAndChoose(/Org b/);

    expect(nav.push).toHaveBeenCalledWith("/dashboard/b/bots");
  });

  it("can pick an organization from /dashboard, where none is active yet", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);

    renderTree(<OrgSwitcher />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Switch organization" })).toHaveTextContent(
        "Select organization",
      ),
    );
    await openAndChoose(/Org b/);

    expect(nav.push).toHaveBeenCalledWith("/dashboard/b");
  });

  it("does not navigate or overwrite the preference when the active organization is chosen", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);
    nav.params = { orgId: "a" };
    nav.pathname = "/dashboard/a";

    renderTree(<OrgSwitcher />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Switch organization" })).toHaveTextContent(
        "Org a",
      ),
    );
    await openAndChoose(/Org a/);

    expect(nav.push).not.toHaveBeenCalled();
    expect(getLastUsedOrgId()).toBe("a");
  });

  it("lists every membership with its role", async () => {
    respondWith([org("a", "OWNER"), org("b", "VIEWER")]);
    nav.params = { orgId: "a" };
    const user = userEvent.setup();

    renderTree(<OrgSwitcher />);
    await user.click(await screen.findByRole("button", { name: "Switch organization" }));

    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: /Org a.*Owner/ })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /Org b.*Viewer/ })).toBeInTheDocument();
  });

  it("offers new organization with no memberships", async () => {
    respondWith([]);
    const user = userEvent.setup();

    renderTree(<OrgSwitcher />);
    await user.click(await screen.findByRole("button", { name: "Switch organization" }));

    await user.click(await screen.findByRole("menuitem", { name: "+ New organization" }));
    expect(nav.push).toHaveBeenCalledWith("/onboarding");
  });

  it("offers new organization alongside memberships", async () => {
    respondWith([org("a", "OWNER")]);
    nav.params = { orgId: "a" };
    const user = userEvent.setup();

    renderTree(<OrgSwitcher />);
    await user.click(await screen.findByRole("button", { name: "Switch organization" }));

    expect(await screen.findByRole("menuitem", { name: "+ New organization" })).toBeInTheDocument();
  });
});
