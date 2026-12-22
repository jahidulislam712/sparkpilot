import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import { waitForEmailActionUrl } from "./helpers";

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
    await expect(page.getByRole("heading", { name: "Welcome to SparkPilot" })).toBeVisible();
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
    await expect(page.getByRole("heading", { name: "Welcome to SparkPilot" })).toBeVisible();
  });
});
