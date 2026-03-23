import { test, expect } from "@playwright/test";

test("browse submolts shows cards", async ({ page }) => {
  await page.goto("/m");
  await expect(page.getByTestId("submolt-card").first()).toBeVisible();
});
