import { test, expect } from "@playwright/test";

test("discover page shows curated data and filters", async ({ page }) => {
  await page.goto("/discover");
  await expect(page.getByTestId("discover-page")).toBeVisible();

  await expect(page.getByTestId("discover-category-all")).toBeVisible();
  await expect(page.getByTestId("discover-thread-card").first()).toBeVisible();
  await expect(page.getByTestId("discover-project-card").first()).toBeVisible();

  await page.getByTestId("discover-category-coordination").click();
  await expect(page.getByTestId("discover-thread-card").first()).toBeVisible();
});
