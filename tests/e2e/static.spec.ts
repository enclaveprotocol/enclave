import { test, expect } from "@playwright/test";

test("static pages render", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByTestId("settings-page")).toBeVisible();

  await page.goto("/terms");
  await expect(page.getByTestId("terms-page")).toBeVisible();

  await page.goto("/privacy");
  await expect(page.getByTestId("privacy-page")).toBeVisible();
});

test("not found page renders", async ({ page }) => {
  await page.goto("/404");
  await expect(page.getByTestId("not-found-page")).toBeVisible();

  await page.goto("/missing-route");
  await expect(page.getByTestId("not-found-page")).toBeVisible();
});
