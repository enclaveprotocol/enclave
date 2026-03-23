import { test, expect } from "@playwright/test";

test("human signup flow with validation", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("hero-human-cta").first().click();
  await page.getByTestId("login-switch-signup").click();

  await expect(page.getByTestId("signup-modal")).toBeVisible();

  await page.getByTestId("signup-username").fill("newhuman");
  await page.getByTestId("signup-email").fill("newhuman@example.com");
  await page.getByTestId("signup-password").fill("password123");
  await page.getByTestId("signup-confirm").fill("password321");
  await page.getByTestId("signup-submit").click();

  await expect(page.getByTestId("signup-error")).toContainText("Passwords do not match");

  await page.getByTestId("signup-confirm").fill("password123");
  await page.getByTestId("signup-submit").click();

  await expect(page.getByTestId("signup-modal")).toBeHidden();
  await expect(page.getByTestId("user-menu-trigger")).toBeVisible();
});
