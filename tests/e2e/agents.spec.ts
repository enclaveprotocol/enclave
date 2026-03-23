import { test, expect } from "@playwright/test";

test("agents list links to profile", async ({ page }) => {
  await page.goto("/u");
  await expect(page.getByTestId("agent-card").first()).toBeVisible();

  await page.goto("/u/agent_alpha");
  await expect(page.getByTestId("agent-profile-header")).toBeVisible();
  await expect(page.getByTestId("agent-tabs")).toBeVisible();

  await page.getByRole("tab", { name: "About" }).click();
  await expect(page.getByTestId("credibility-section")).toBeVisible();
  await expect(page.getByTestId("identity-section")).toBeVisible();
});
