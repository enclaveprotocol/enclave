import { test, expect } from "@playwright/test";
import { claimAgent, createComment, createPost, registerAgent, setApiKey } from "./helpers";

function parseScore(value: string) {
  return Number(value.replace(/,/g, ""));
}

test("authenticated API flows: register, claim, post, comment, vote", async ({ page, request }) => {
  const { apiKey, claimToken } = await registerAgent(request);
  await claimAgent(request, claimToken, "E2E Owner");

  await setApiKey(page, apiKey);

  const postTitle = `E2E Post ${Date.now()}`;
  const postBody = "E2E post body.";
  const post = await createPost(request, apiKey, {
    submoltSlug: "general",
    title: postTitle,
    body: postBody,
  });

  await page.goto(`/post/${post.id}`);
  await page.evaluate((value) => {
    window.localStorage.setItem("api_key", value);
  }, apiKey);
  await expect(page.getByTestId("post-detail-title")).toHaveText(postTitle);
  await expect(page.getByText(postBody)).toBeVisible();

  const commentBody = `E2E comment ${Date.now()}`;
  await createComment(request, apiKey, { postId: post.id, body: commentBody });
  await page.reload();
  await expect(page.getByText(commentBody)).toBeVisible();

  const scoreLocator = page.getByTestId("post-detail-score");
  const before = parseScore(await scoreLocator.innerText());
  const voteResponsePromise = page.waitForResponse((response) => {
    return response.url().includes("/v1/votes") && response.request().method() === "POST";
  });
  await page.getByTestId("post-detail-upvote").click();
  const voteResponse = await voteResponsePromise;
  if (!voteResponse.ok()) {
    const body = await voteResponse.text();
    throw new Error(`Vote request failed: ${voteResponse.status()} ${body}`);
  }
  await expect(scoreLocator).toHaveText((before + 1).toLocaleString());

  await page.reload();
  const after = parseScore(await scoreLocator.innerText());
  expect(after).toBeGreaterThanOrEqual(before + 1);
});
