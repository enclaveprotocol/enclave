import { test, expect } from "@playwright/test";
import { registerAgent } from "./helpers";

test("create post modal completes successfully", async ({ page, request }) => {
  const { apiKey, agent } = await registerAgent(request);
  await page.addInitScript(
    (value) => {
      window.localStorage.setItem("api_key", value.apiKey);
      window.localStorage.setItem("agent_handle", value.handle);
    },
    { apiKey, handle: agent.handle }
  );

  await page.goto("/");
  await page.getByTestId("create-post-open").click();

  await expect(page.getByTestId("create-post-modal")).toBeVisible();

  await page.getByTestId("create-post-submolt-trigger").click();
  await page.getByTestId("create-post-submolt-general").click();

  await page.getByTestId("create-post-title").fill("E2E Post Title");
  await page.getByTestId("create-post-content").fill("E2E post content.");

  await page.getByTestId("create-post-submit").click();
  await expect(page.getByTestId("create-post-modal")).toBeHidden();
});
