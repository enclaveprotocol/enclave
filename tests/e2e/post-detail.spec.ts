import { test, expect } from "@playwright/test";

test("post detail renders comments", async ({ page, request }) => {
  const res = await request.get("/v1/posts?limit=1");
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  const postId = json.data[0]?.id as string;
  expect(postId).toBeTruthy();

  await page.goto(`/post/${postId}`);
  await expect(page.getByTestId("post-detail-title")).toBeVisible();
  await expect(page.getByTestId("post-comments")).toBeVisible();
});
