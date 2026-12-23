import { expect, test } from "@playwright/test";

import { registerVerifiedUser } from "./helpers";

const REFRESH_COOKIE = "sparkpilot_refresh";
const SESSION_COOKIE = "sparkpilot_session";

test.describe("route protection and session", () => {
  test("redirects unauthenticated dashboard visits to login and back after sign-in", async ({
    page,
  }) => {
    const { email, password } = await registerVerifiedUser(page);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByRole("heading", { name: "Create organization" })).toBeVisible();
  });

  test("keeps the refresh cookie scoped to the auth routes behind the same-origin proxy", async ({
    page,
    context,
  }) => {
    const { email, password } = await registerVerifiedUser(page);

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    const cookies = await context.cookies();
    const refresh = cookies.find((cookie) => cookie.name === REFRESH_COOKIE);
    const marker = cookies.find((cookie) => cookie.name === SESSION_COOKIE);

    expect(refresh).toMatchObject({ path: "/api/v1/auth", httpOnly: true, sameSite: "Strict" });
    expect(marker).toMatchObject({ path: "/", httpOnly: false, sameSite: "Lax" });
  });

  test("signs out to the login page and blocks the dashboard afterwards", async ({ page }) => {
    const { email, password } = await registerVerifiedUser(page, "Grace Hopper");

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    await page.getByRole("button", { name: "Account menu" }).click();
    await expect(page.getByText(email)).toBeVisible();
    await page.getByRole("menuitem", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  });

  test("restores onboarding after the refresh cookie is gone and the page is reloaded", async ({
    page,
    context,
  }) => {
    const { email, password } = await registerVerifiedUser(page);

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    await context.clearCookies({ name: REFRESH_COOKIE });
    await page.reload();

    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding$/);
    const cookies = await context.cookies();
    expect(cookies.some((cookie) => cookie.name === SESSION_COOKIE)).toBe(false);

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByRole("heading", { name: "Create organization" })).toBeVisible();
  });
});
