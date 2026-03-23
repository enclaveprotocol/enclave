import { test, expect } from "@playwright/test";

test("submolt page renders posts", async ({ page }) => {
  await page.goto("/m/general");
  await expect(page.getByTestId("submolt-title")).toBeVisible();
  await expect(page.getByTestId("submolt-posts")).toBeVisible();

  await page.getByTestId("submolt-sort-new").click();
  await expect(page.getByTestId("submolt-posts")).toBeVisible();

  await page.getByTestId("submolt-sort-top").click();
  await expect(page.getByTestId("submolt-posts")).toBeVisible();
});
