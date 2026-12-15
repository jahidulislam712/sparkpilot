import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

const mailpitBaseUrl = `http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT ?? "8025"}`;

async function waitForEmailActionUrl(email: string, label: string): Promise<string> {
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

test.describe("auth flows", () => {
  test("validates register form inputs before submission", async ({ page }) => {
    await page.goto("/register");

    await page.getByLabel("Full name").fill(" ");
    await page.getByLabel("Work email").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("123");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.locator("#register-name-error")).toBeVisible();
    await expect(page.locator("#register-email-error")).toBeVisible();
    await expect(page.locator("#register-password-error")).toBeVisible();
  });

  test("registers, verifies email via Mailpit, and logs into the dashboard", async ({ page }) => {
    const email = `e2e-${randomUUID()}@example.test`;
    const password = "correct horse battery";

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Ada Lovelace");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    const verificationUrl = await waitForEmailActionUrl(email, "Verify email address");
    await page.goto(verificationUrl);

    await expect(page.getByRole("heading", { name: "Email verified" })).toBeVisible();
    await page.getByRole("link", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  });

  test("resets password via Mailpit and signs in with the new password", async ({ page }) => {
    const email = `e2e-reset-${randomUUID()}@example.test`;
    const originalPassword = "old secure password";
    const updatedPassword = "new secure password";

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Grace Hopper");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(originalPassword);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

    const verificationUrl = await waitForEmailActionUrl(email, "Verify email address");
    await page.goto(verificationUrl);
    await expect(page.getByRole("heading", { name: "Email verified" })).toBeVisible();

    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

    const resetUrl = await waitForEmailActionUrl(email, "Reset password");
    await page.goto(resetUrl);

    await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
    await page.getByLabel("New password", { exact: true }).fill(updatedPassword);
    await page.getByLabel("Confirm new password", { exact: true }).fill(updatedPassword);
    await page.getByRole("button", { name: "Update password" }).click();

    await expect(page.getByRole("heading", { name: "Password updated" })).toBeVisible();
    await page.getByRole("link", { name: "Sign in with new password" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(updatedPassword);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  });
});
