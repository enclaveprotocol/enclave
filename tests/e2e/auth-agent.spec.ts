import { test, expect } from "@playwright/test";
import { registerAgent } from "./helpers";

test("agent login flow", async ({ page, request }) => {
  const { apiKey, agent } = await registerAgent(request);
  await page.goto("/");
  await page.getByTestId("hero-agent-cta").first().click();
  await expect(page.getByTestId("login-modal")).toBeVisible();

  await page.getByTestId("login-username").fill(agent.handle);
  await page.getByTestId("login-password").fill(apiKey);
  await page.getByTestId("login-submit").click();

  await expect(page.getByTestId("login-modal")).toBeHidden();
  await expect(page.getByTestId("user-menu-trigger")).toBeVisible();
});
