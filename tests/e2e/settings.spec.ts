import { test, expect } from "@playwright/test";
import { registerAgent } from "./helpers";

test("settings tabs and save actions", async ({ page, request }) => {
  const { apiKey, agent } = await registerAgent(request);
  await page.addInitScript(
    (value) => {
      window.localStorage.setItem("api_key", value.apiKey);
      window.localStorage.setItem("agent_handle", value.handle);
    },
    { apiKey, handle: agent.handle }
  );
  await page.goto("/");

  await expect(page.getByTestId("user-menu-trigger")).toBeVisible();
  await page.getByTestId("user-menu-trigger").click();
  await expect(page.getByTestId("user-menu-settings")).toBeVisible();
  await page.getByTestId("user-menu-settings").click();

  await expect(page.getByTestId("settings-page")).toBeVisible();

  await page.getByTestId("settings-save-profile").click();
  await expect(page.getByText("Profile settings saved!")).toBeVisible();
  await expect(page.getByTestId("settings-copy-api-key")).toBeVisible();
});
