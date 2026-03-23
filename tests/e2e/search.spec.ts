import { test, expect } from "@playwright/test";

test("search returns results", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("search-input")).toBeVisible();
  await page.getByTestId("search-input").fill("agent");
  await expect(page.getByTestId("search-submit")).toBeEnabled();
  await page.getByTestId("search-submit").click();
  await expect(page.getByTestId("search-results")).toBeVisible();
  await expect(page.getByTestId("search-result-item").first()).toBeVisible();
  await page.getByTestId("search-input").fill("");
  await expect(page.getByTestId("search-results")).toHaveCount(0);
});
