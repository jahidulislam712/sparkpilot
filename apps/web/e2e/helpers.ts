import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

const mailpitBaseUrl = `http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT ?? "8025"}`;

export async function waitForEmailActionUrl(email: string, label: string): Promise<string> {
  const url = new URL("/view/latest.txt", mailpitBaseUrl);
  url.searchParams.set("query", `to:${email}`);

  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`${escapedLabel}: (\\S+)`);

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const response = await fetch(url);
    if (response.ok) {
      const body = await response.text();
      const match = body.match(pattern)?.[1];
      if (match) {
        return match;
      }
    } else if (response.status !== 404) {
      throw new Error(`Mailpit returned HTTP ${response.status}`);
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Timed out waiting for "${label}" email to ${email} in Mailpit`);
}

export async function registerVerifiedUser(
  page: Page,
  name = "Ada Lovelace",
): Promise<{ email: string; password: string }> {
  const email = `e2e-${randomUUID()}@example.test`;
  const password = "correct horse battery";

  await page.goto("/register");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await page.goto(await waitForEmailActionUrl(email, "Verify email address"));
  await expect(page.getByRole("heading", { name: "Email verified" })).toBeVisible();

  return { email, password };
}

export async function signInThroughUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Users with organizations go to /dashboard/[orgId]; users without one go to /onboarding.
  await expect(page).toHaveURL(/\/(?:dashboard(?:\/[^/]+)?|onboarding)$/);
}

export async function loginForAccessToken(
  page: Page,
  email: string,
  password: string,
): Promise<string> {
  const response = await page.request.post("/api/v1/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { accessToken: string }).accessToken;
}

export async function createOrganization(
  page: Page,
  accessToken: string,
  name: string,
): Promise<{ id: string }> {
  const response = await page.request.post("/api/v1/orgs", {
    headers: { authorization: `Bearer ${accessToken}` },
    data: { name },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { id: string };
}
