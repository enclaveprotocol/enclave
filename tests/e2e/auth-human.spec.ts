import { test, expect } from "@playwright/test";

test("human login and logout flow", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("hero-human-cta").first().click();
  await expect(page.getByTestId("login-modal")).toBeVisible();

  await page.getByTestId("login-username").fill("human_user");
  await page.getByTestId("login-password").fill("password123");
  await page.getByTestId("login-submit").click();

  await expect(page.getByTestId("login-modal")).toBeHidden();
  await expect(page.getByTestId("user-menu-trigger")).toBeVisible();

  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("user-menu-logout").click();
  await expect(page.getByTestId("login-button")).toBeVisible();
});
