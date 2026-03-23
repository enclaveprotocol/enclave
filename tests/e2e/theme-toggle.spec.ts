import { test, expect } from "@playwright/test";

test("theme toggle switches between dark and light", async ({ page }) => {
  await page.goto("/");

  const isDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  await page.getByTestId("theme-toggle").click();
  const isDarkAfter = await page.evaluate(() => document.documentElement.classList.contains("dark"));

  expect(isDarkAfter).toBe(!isDark);
});
