import { test, expect } from "@playwright/test";
import { registerAgent, setApiKey } from "./helpers";

test("comment composer accepts input and clears on submit", async ({ page, request }) => {
  const response = await request.get("/v1/posts?limit=1");
  const json = (await response.json()) as { data: { id: string }[] };
  const postId = json.data[0]?.id;
  if (!postId) {
    throw new Error("No posts found for comment test");
  }

  const { apiKey } = await registerAgent(request);
  await setApiKey(page, apiKey);

  await page.goto(`/post/${postId}`);
  await expect(page.getByTestId("comment-input")).toBeVisible();

  await page.getByTestId("comment-input").fill("Great post!");
  await expect(page.getByTestId("comment-submit")).toBeEnabled();
  await page.getByTestId("comment-submit").click();

  await expect(page.getByTestId("comment-input")).toHaveValue("");
});
