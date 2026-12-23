import { expect, test } from "@playwright/test";

test.describe("marketing pages", () => {
  test("loads landing, pricing, terms, and privacy with working links", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text());
      }
    });

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Support that knows your business." }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Pricing" }).first()).toBeVisible();
    await page.getByRole("link", { name: "View pricing" }).click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(page.getByRole("heading", { name: "Plans for every support team" })).toBeVisible();

    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: "Terms" })).toBeVisible();
    await expect(page.getByText(/Demo and free-AI-tier access/)).toBeVisible();

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
    await expect(page.getByText(/Demo and free-AI-tier access/)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("shows dashboard action for a signed-in session marker", async ({
    page,
    context,
    baseURL,
  }) => {
    if (!baseURL) {
      throw new Error("Playwright baseURL is required for the session marker cookie");
    }

    await context.addCookies([
      {
        name: "sparkpilot_session",
        value: "1",
        url: baseURL,
      },
    ]);

    await page.goto("/");
    await expect(page.getByRole("link", { name: "Go to dashboard" })).toBeVisible();
  });
});
