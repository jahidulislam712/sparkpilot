import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  loginForAccessToken,
  registerVerifiedUser,
  signInThroughUi,
  waitForEmailActionUrl,
  createOrganization,
} from "./helpers";

test.describe("organization context and permissions", () => {
  test("accepts an invitation with signup and joins the organization", async ({
    page,
    browser,
    baseURL,
  }) => {
    const owner = await registerVerifiedUser(page, "Invitation Owner");
    const ownerToken = await loginForAccessToken(page, owner.email, owner.password);
    const organization = await createOrganization(page, ownerToken, "Invitation Signup Org");
    const inviteeEmail = `invitee-${randomUUID()}@example.test`;

    const invitation = await page.request.post(`/api/v1/orgs/${organization.id}/invitations`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      data: { email: inviteeEmail, role: "AGENT" },
    });
    expect(invitation.status()).toBe(201);

    const invitationUrl = await waitForEmailActionUrl(inviteeEmail, "Accept invitation");
    const inviteeContext = await browser.newContext(baseURL ? { baseURL } : {});
    const inviteePage = await inviteeContext.newPage();
    await inviteePage.goto(invitationUrl);

    await expect(
      inviteePage.getByRole("heading", { name: "Create account to join" }),
    ).toBeVisible();
    await expect(inviteePage.getByLabel("Email")).toHaveValue(inviteeEmail);
    await inviteePage.getByLabel("Full name").fill("Invitation Invitee");
    await inviteePage.getByLabel("Password", { exact: true }).fill("correct horse battery");
    await inviteePage.getByRole("button", { name: "Join Invitation Signup Org" }).click();

    await expect(inviteePage).toHaveURL(`/dashboard/${organization.id}`);
    await inviteeContext.close();
  });

  test("shows wrong-account state and unavailable state for revoked invitations", async ({
    page,
    browser,
    baseURL,
  }) => {
    const owner = await registerVerifiedUser(page, "Wrong Account Owner");
    const ownerToken = await loginForAccessToken(page, owner.email, owner.password);
    const organization = await createOrganization(page, ownerToken, "Wrong Account Org");

    const inviteeContext = await browser.newContext(baseURL ? { baseURL } : {});
    const inviteePage = await inviteeContext.newPage();
    const invitee = await registerVerifiedUser(inviteePage, "Invited Viewer");
    await signInThroughUi(inviteePage, invitee.email, invitee.password);

    const invited = await page.request.post(`/api/v1/orgs/${organization.id}/invitations`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      data: { email: invitee.email, role: "VIEWER" },
    });
    expect(invited.status()).toBe(201);
    const invitation = (await invited.json()) as { id: string };
    const invitationUrl = await waitForEmailActionUrl(invitee.email, "Accept invitation");

    const wrongContext = await browser.newContext(baseURL ? { baseURL } : {});
    const wrongPage = await wrongContext.newPage();
    const wrong = await registerVerifiedUser(wrongPage, "Wrong Viewer");
    await signInThroughUi(wrongPage, wrong.email, wrong.password);
    await wrongPage.goto(invitationUrl);
    await expect(wrongPage.getByRole("heading", { name: "Wrong account" })).toBeVisible();
    await expect(wrongPage.getByText(new RegExp(invitee.email))).toBeVisible();
    await wrongPage.getByRole("button", { name: "Sign out" }).click();

    await page.request.delete(`/api/v1/orgs/${organization.id}/invitations/${invitation.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    await inviteePage.goto(invitationUrl);
    await expect(
      inviteePage.getByRole("heading", { name: "Invitation unavailable" }),
    ).toBeVisible();

    await wrongContext.close();
    await inviteeContext.close();
  });

  test("accepts an invitation as the matching signed-in account", async ({
    page,
    browser,
    baseURL,
  }) => {
    const owner = await registerVerifiedUser(page, "Matching Owner");
    const ownerToken = await loginForAccessToken(page, owner.email, owner.password);
    const organization = await createOrganization(page, ownerToken, "Matching Invitation Org");

    const inviteeContext = await browser.newContext(baseURL ? { baseURL } : {});
    const inviteePage = await inviteeContext.newPage();
    const invitee = await registerVerifiedUser(inviteePage, "Matching Invitee");
    await signInThroughUi(inviteePage, invitee.email, invitee.password);

    const invited = await page.request.post(`/api/v1/orgs/${organization.id}/invitations`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      data: { email: invitee.email, role: "ADMIN" },
    });
    expect(invited.status()).toBe(201);

    const invitationUrl = await waitForEmailActionUrl(invitee.email, "Accept invitation");
    await inviteePage.goto(invitationUrl);
    await expect(
      inviteePage.getByRole("heading", { name: "Join Matching Invitation Org" }),
    ).toBeVisible();
    await inviteePage.getByRole("button", { name: "Join Matching Invitation Org" }).click();
    await expect(inviteePage).toHaveURL(`/dashboard/${organization.id}`);

    await inviteeContext.close();
  });

  test("confirms member removal before changing organization access", async ({
    page,
    browser,
    baseURL,
  }) => {
    const owner = await registerVerifiedUser(page, "Removal Owner");
    const ownerToken = await loginForAccessToken(page, owner.email, owner.password);
    const organization = await createOrganization(page, ownerToken, "Removal Confirmation Org");

    const memberContext = await browser.newContext(baseURL ? { baseURL } : {});
    const memberPage = await memberContext.newPage();
    const member = await registerVerifiedUser(memberPage, "Removal Target");
    const memberToken = await loginForAccessToken(memberPage, member.email, member.password);
    const invited = await page.request.post(`/api/v1/orgs/${organization.id}/invitations`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      data: { email: member.email, role: "AGENT" },
    });
    expect(invited.status()).toBe(201);

    const invitationUrl = await waitForEmailActionUrl(member.email, "Accept invitation");
    const invitationToken = new URL(invitationUrl).hash.replace(/^#token=/, "");
    expect(invitationToken).toBeTruthy();
    const accepted = await memberPage.request.post("/api/v1/orgs/invitations/accept", {
      headers: { authorization: `Bearer ${memberToken}` },
      data: { token: invitationToken },
    });
    expect(accepted.status()).toBe(200);

    await signInThroughUi(page, owner.email, owner.password);
    await page.goto(`/dashboard/${organization.id}/members`);
    const memberRow = page.getByRole("row").filter({ hasText: member.email });
    await expect(memberRow).toBeVisible();

    await memberRow.getByRole("button", { name: "Remove" }).click();
    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).toBeHidden();
    await expect(memberRow).toBeVisible();

    await memberRow.getByRole("button", { name: "Remove" }).click();
    await confirmation.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(confirmation).toBeHidden();
    await expect(memberRow).toHaveCount(0);

    await memberContext.close();
  });

  test("allows organizations with the same name", async ({ page }) => {
    const user = await registerVerifiedUser(page);
    const token = await loginForAccessToken(page, user.email, user.password);
    const name = `Repeated ${randomUUID()}`;

    const first = await createOrganization(page, token, name);
    const second = await createOrganization(page, token, name);

    expect(second.id).not.toBe(first.id);
  });

  test("creates an organization from onboarding once on double submit", async ({ page }) => {
    const user = await registerVerifiedUser(page, "Onboarding Owner");
    await signInThroughUi(page, user.email, user.password);

    await expect(page).toHaveURL(/\/onboarding$/);
    await page.getByLabel("Organization name").fill("Onboarding Org");
    const submit = page.getByRole("button", { name: "Create organization" });
    await submit.dblclick();

    await expect(page).toHaveURL(/\/dashboard\/[^/]+$/);
    await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(
      "Onboarding Org",
    );
  });

  test("hides write navigation from a VIEWER while the API rejects forged calls", async ({
    page,
    browser,
    baseURL,
  }) => {
    const owner = await registerVerifiedUser(page, "Olive Owner");
    const ownerToken = await loginForAccessToken(page, owner.email, owner.password);
    const ownerHeaders = { authorization: `Bearer ${ownerToken}` };

    const organizationName = "Analytical Engines";
    const organization = await createOrganization(page, ownerToken, organizationName);

    const viewerContext = await browser.newContext(baseURL ? { baseURL } : {});
    const viewerPage = await viewerContext.newPage();
    const viewer = await registerVerifiedUser(viewerPage, "Vic Viewer");

    const invited = await page.request.post(`/api/v1/orgs/${organization.id}/invitations`, {
      headers: ownerHeaders,
      data: { email: viewer.email, role: "VIEWER" },
    });
    expect(invited.status()).toBe(201);

    const invitationUrl = await waitForEmailActionUrl(viewer.email, "Accept invitation");
    const invitationToken = new URL(invitationUrl).hash.replace(/^#token=/, "");
    expect(invitationToken).toBeTruthy();

    const viewerToken = await loginForAccessToken(viewerPage, viewer.email, viewer.password);
    const viewerHeaders = { authorization: `Bearer ${viewerToken}` };
    const accepted = await viewerPage.request.post("/api/v1/orgs/invitations/accept", {
      headers: viewerHeaders,
      data: { token: invitationToken },
    });
    expect(accepted.status()).toBe(200);

    // The owner sees the full navigation.
    await signInThroughUi(page, owner.email, owner.password);
    await expect(page).toHaveURL(`/dashboard/${organization.id}`);
    const ownerNav = page.getByRole("navigation", { name: "Dashboard navigation" });
    await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(
      organizationName,
    );
    await expect(ownerNav.getByRole("link", { name: "Members" })).toBeVisible();
    await expect(ownerNav.getByRole("link", { name: "Settings" })).toBeVisible();

    // The viewer sees read-only navigation.
    await signInThroughUi(viewerPage, viewer.email, viewer.password);
    await expect(viewerPage).toHaveURL(`/dashboard/${organization.id}`);
    const viewerNav = viewerPage.getByRole("navigation", { name: "Dashboard navigation" });
    await expect(viewerPage.getByRole("button", { name: "Switch organization" })).toHaveText(
      organizationName,
    );
    await expect(viewerNav.getByRole("link", { name: "Bots" })).toBeVisible();
    await expect(viewerNav.getByRole("link", { name: "Inbox" })).toBeVisible();
    await expect(viewerNav.getByRole("link", { name: "Bots" })).toHaveAttribute(
      "href",
      `/dashboard/${organization.id}/bots`,
    );
    await expect(viewerNav.getByRole("link", { name: "Members" })).toHaveCount(0);
    await expect(viewerNav.getByRole("link", { name: "Settings" })).toHaveCount(0);
    await viewerPage.goto(`/dashboard/${organization.id}/settings`);
    await expect(viewerPage.getByRole("heading", { name: "Forbidden" })).toBeVisible();

    // Forged calls bypass the UI and are still rejected by the API.
    const forgedInvite = await viewerPage.request.post(
      `/api/v1/orgs/${organization.id}/invitations`,
      { headers: viewerHeaders, data: { email: "intruder@example.test", role: "ADMIN" } },
    );
    expect(forgedInvite.status()).toBe(403);
    expect(((await forgedInvite.json()) as { code: string }).code).toBe("PERMISSION_DENIED");

    const forgedUpdate = await viewerPage.request.patch(`/api/v1/orgs/${organization.id}`, {
      headers: viewerHeaders,
      data: { name: "Hijacked" },
    });
    expect(forgedUpdate.status()).toBe(403);

    await viewerContext.close();
  });

  test("keeps a user without organizations out of tenant data and explains why", async ({
    page,
  }) => {
    const user = await registerVerifiedUser(page);
    await signInThroughUi(page, user.email, user.password);

    await expect(page.getByRole("heading", { name: "No organization" })).toBeVisible();
    await expect(page.getByText(/not a member of any organization/)).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Dashboard navigation" })
        .getByRole("link", { name: "Members" }),
    ).toHaveCount(0);
  });

  test("puts the organization in the URL, switches between organizations and remembers the last one", async ({
    page,
  }) => {
    const user = await registerVerifiedUser(page);
    const token = await loginForAccessToken(page, user.email, user.password);
    const first = await createOrganization(page, token, "First Org");
    const second = await createOrganization(page, token, "Second Org");

    await signInThroughUi(page, user.email, user.password);
    const switcher = page.getByRole("button", { name: "Switch organization" });
    await expect(page).toHaveURL(`/dashboard/${first.id}`);
    await expect(switcher).toHaveText("First Org");

    await switcher.click();
    await page.getByRole("menuitem", { name: /Second Org/ }).click();
    await expect(page).toHaveURL(`/dashboard/${second.id}`);
    await expect(switcher).toHaveText("Second Org");

    // /dashboard now goes to the last used organization instead of the first one.
    await page.goto("/dashboard");
    await expect(page).toHaveURL(`/dashboard/${second.id}`);
    await expect(switcher).toHaveText("Second Org");
  });

  test("shows not-found for an organization id the user does not belong to", async ({ page }) => {
    const owner = await registerVerifiedUser(page);
    const ownerToken = await loginForAccessToken(page, owner.email, owner.password);
    const foreign = await createOrganization(page, ownerToken, "Owner Only Org");

    const outsiderContext = await page.context().browser()!.newContext();
    const outsiderPage = await outsiderContext.newPage();
    const outsider = await registerVerifiedUser(outsiderPage, "Olga Outsider");
    await createOrganization(
      outsiderPage,
      await loginForAccessToken(outsiderPage, outsider.email, outsider.password),
      "Outsider Org",
    );
    await signInThroughUi(outsiderPage, outsider.email, outsider.password);

    await outsiderPage.goto(`/dashboard/${foreign.id}`);
    await expect(outsiderPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(
      outsiderPage.getByRole("navigation", { name: "Dashboard navigation" }),
    ).toHaveCount(0);

    await outsiderPage.goto("/dashboard/not-a-real-org");
    await expect(outsiderPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(
      outsiderPage.locator("aside").getByRole("link", { name: "SparkPilot" }),
    ).toBeVisible();
    await expect(outsiderPage.locator("header")).toBeVisible();

    await outsiderContext.close();
  });
});
