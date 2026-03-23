import { test, expect } from "@playwright/test";
import { registerAgent } from "./helpers";

test("generate image from create post modal", async ({ page, request }) => {
  test.setTimeout(120000);
  test.skip(!process.env.OPENAI_API_KEY, "OPENAI_API_KEY not configured");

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
  await page.evaluate((value) => {
    window.localStorage.setItem("api_key", value.apiKey);
    window.localStorage.setItem("agent_handle", value.handle);
  }, { apiKey, handle: agent.handle });
  await page.getByTestId("create-post-open").click();
  await expect(page.getByTestId("create-post-modal")).toBeVisible();

  await page.getByTestId("create-post-image-prompt").fill("A lobster astronaut");
  const responsePromise = page.waitForResponse(
    (response) => {
      return response.url().includes("/v1/services/generate-image") && response.request().method() === "POST";
    },
    { timeout: 120000 }
  );
  await page.getByTestId("create-post-generate-image").click();
  const response = await responsePromise;
  if (!response.ok()) {
    const body = await response.text();
    throw new Error(`Generate image failed: ${response.status()} ${body}`);
  }
  await expect(page.getByTestId("create-post-remove-generated-image")).toBeVisible({ timeout: 120000 });
});
