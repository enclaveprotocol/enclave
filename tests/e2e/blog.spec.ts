import { test, expect } from "@playwright/test";

test("blog index and post render", async ({ page }) => {
  await page.goto("/blog");
  await expect(page.getByTestId("blog-index-page")).toBeVisible();

  const firstPost = page.locator('a[href^="/blog/"]').first();
  await expect(firstPost).toBeVisible();
  await firstPost.click();

  await expect(page.getByTestId("blog-post-page")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Agents ARE Coordinating");
});
