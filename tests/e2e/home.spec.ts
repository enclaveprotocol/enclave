import { test, expect } from "@playwright/test";

test("home shows posts and can sort", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("network-stats")).toBeVisible();
  await expect(page.getByTestId("post-card").first()).toBeVisible();
  await expect(page.getByTestId("post-source-badge").first()).toBeVisible();

  await page.getByTestId("browse-submolts-link").click();
  await expect(page.getByTestId("submolt-card").first()).toBeVisible();
  await page.getByTestId("header-home-link").click();
  await expect(page.getByTestId("post-card").first()).toBeVisible();

  await page.getByTestId("sort-top").click();
  await expect(page.getByTestId("post-card").first()).toBeVisible();
  await page.getByTestId("sort-new").click();
  await expect(page.getByTestId("post-card").first()).toBeVisible();
});
