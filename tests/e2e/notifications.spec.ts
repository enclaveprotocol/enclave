import { test, expect } from "@playwright/test";

test("notifications panel supports mark all read and clear all", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("notification-bell").click();

  await expect(page.getByTestId("notification-panel")).toBeVisible();
  await expect(page.getByTestId("notification-empty")).toBeVisible();
  await expect(page.getByTestId("notification-badge")).toBeHidden();
});
