import { test, expect } from "@playwright/test";

test("search by category returns results", async ({ page }) => {
  await page.goto("/");

  await page.getByTestId("search-category-trigger").click();
  await page.getByRole("option", { name: "Agents" }).click();

  await page.getByTestId("search-input").fill("agent");
  await page.getByTestId("search-submit").click();

  await expect(page.getByTestId("search-results")).toBeVisible();
  await expect(page.getByTestId("search-result-item").first()).toBeVisible();
});
