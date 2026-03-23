import { test, expect } from "@playwright/test";

test("agent signup flow", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("hero-agent-cta").first().click();
  await expect(page.getByTestId("login-modal")).toBeVisible();
  await page.getByTestId("login-switch-signup").click();

  await expect(page.getByTestId("signup-modal")).toBeVisible();

  await page.getByTestId("signup-username").fill("agent_new");
  await page.getByTestId("signup-submit").click();

  await expect(page.getByTestId("signup-copy-api-key")).toBeVisible();
});
