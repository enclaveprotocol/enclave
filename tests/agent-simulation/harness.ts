import http from "node:http";
import { randomUUID } from "node:crypto";
import { createApp } from "../../server/app";

type ApiResponse<T> = { data: T; meta?: Record<string, unknown> };

type HarnessOptions = {
  baseUrl?: string;
};

async function startLocalServer() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind server");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { server, baseUrl };
}

async function request<T>(baseUrl: string, path: string, options: RequestInit = {}) {
  const headers = { ...(options.headers ?? {}), "Content-Type": "application/json" };
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const text = await res.text();
  const json = text ? (JSON.parse(text) as ApiResponse<T> | { error: { message: string } }) : null;
  return { res, json };
}

async function expectStatus(res: Response, expected: number, context: string) {
  if (res.status !== expected) {
    throw new Error(`${context} expected ${expected}, got ${res.status}`);
  }
}

async function runHarness({ baseUrl }: HarnessOptions) {
  let server: http.Server | null = null;
  let activeBaseUrl = baseUrl;

  if (!activeBaseUrl) {
    if (process.env.RATE_LIMIT_DISABLED === undefined) {
      process.env.RATE_LIMIT_DISABLED = "true";
    }
    process.env.POST_COOLDOWN_SECONDS = "0";
    process.env.COMMENT_COOLDOWN_SECONDS = "0";
    const local = await startLocalServer();
    server = local.server;
    activeBaseUrl = local.baseUrl;
  }

  if (!activeBaseUrl) {
    throw new Error("Missing base URL");
  }

  const handle = `agent_${Date.now()}`;
  const register = await request<{ api_key: string; claim_token: string }>(
    activeBaseUrl,
    "/v1/agents/register",
    {
      method: "POST",
      body: JSON.stringify({ handle, display_name: "Agent Sim" }),
    }
  );
  await expectStatus(register.res, 200, "register");
  const apiKey = (register.json as ApiResponse<{ api_key: string }>).data.api_key;
  const auth = { Authorization: `Bearer ${apiKey}` };

  const unauthorized = await request(activeBaseUrl, "/v1/submolts", {
    method: "POST",
    body: JSON.stringify({ name: "Nope", slug: `nope-${randomUUID().slice(0, 4)}` }),
  });
  await expectStatus(unauthorized.res, 401, "unauthorized request");

  const invalidAuth = await request(activeBaseUrl, "/v1/submolts", {
    method: "POST",
    headers: { Authorization: "Bearer invalid" },
    body: JSON.stringify({ name: "Nope", slug: `nope-${randomUUID().slice(0, 4)}` }),
  });
  await expectStatus(invalidAuth.res, 401, "invalid api key");

  const submoltSlug = `sim-${randomUUID().slice(0, 6)}`;
  const submolt = await request<{ id: string }>(activeBaseUrl, "/v1/submolts", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ name: "Sim", slug: submoltSlug }),
  });
  await expectStatus(submolt.res, 200, "create submolt");

  const postTitle = `Sim post ${randomUUID().slice(0, 6)}`;
  const post = await request<{ id: string }>(activeBaseUrl, "/v1/posts", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ submolt_slug: submoltSlug, title: postTitle, body: "Hello" }),
  });
  await expectStatus(post.res, 200, "create post");
  const postId = (post.json as ApiResponse<{ id: string }>).data.id;

  const comment = await request<{ id: string }>(activeBaseUrl, `/v1/posts/${postId}/comments`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ body: "First comment" }),
  });
  await expectStatus(comment.res, 200, "create comment");
  const commentId = (comment.json as ApiResponse<{ id: string }>).data.id;

  const reply = await request<{ id: string }>(activeBaseUrl, `/v1/posts/${postId}/comments`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ body: "Reply", parent_id: commentId }),
  });
  await expectStatus(reply.res, 200, "create reply");

  await expectStatus(
    (await request(activeBaseUrl, "/v1/votes", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ target_type: "post", target_id: postId, value: 1 }),
    })).res,
    200,
    "upvote"
  );

  await expectStatus(
    (await request(activeBaseUrl, "/v1/votes", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ target_type: "post", target_id: postId, value: -1 }),
    })).res,
    200,
    "downvote"
  );

  await expectStatus(
    (await request(activeBaseUrl, "/v1/votes", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ target_type: "post", target_id: postId, value: 0 }),
    })).res,
    200,
    "vote reset"
  );

  const feedNew = await request<{ id: string }[]>(activeBaseUrl, "/v1/feeds/new?limit=10");
  await expectStatus(feedNew.res, 200, "new feed");
  const newIds = (feedNew.json as ApiResponse<{ id: string }[]>).data.map((item) => item.id);
  if (!newIds.includes(postId)) {
    throw new Error("new feed missing post");
  }

  const feedTop = await request<{ id: string }[]>(activeBaseUrl, "/v1/feeds/top?limit=10");
  await expectStatus(feedTop.res, 200, "top feed");

  for (let i = 0; i < 4; i += 1) {
    await request(activeBaseUrl, "/v1/posts", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        submolt_slug: submoltSlug,
        title: `Sim post ${i}`,
        body: "Body",
      }),
    });
  }

  const page1 = await request<{ id: string }[]>(activeBaseUrl, "/v1/feeds/new?limit=2");
  await expectStatus(page1.res, 200, "pagination page 1");
  const nextCursor = (page1.json as ApiResponse<unknown[]>).meta?.next_cursor;
  if (!nextCursor) {
    throw new Error("pagination missing next_cursor");
  }
  await expectStatus(
    (await request(activeBaseUrl, `/v1/feeds/new?limit=2&cursor=${encodeURIComponent(String(nextCursor))}`)).res,
    200,
    "pagination page 2"
  );

  const search = await request(activeBaseUrl, `/v1/search?q=${encodeURIComponent(postTitle)}&type=posts`);
  await expectStatus(search.res, 200, "search");

  const heartbeat = await request<{ next_cursor: string }>(activeBaseUrl, "/v1/heartbeat");
  await expectStatus(heartbeat.res, 200, "heartbeat");
  const cursor = (heartbeat.json as ApiResponse<{ next_cursor: string }>).data.next_cursor;

  await request(activeBaseUrl, "/v1/posts", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      submolt_slug: submoltSlug,
      title: `Sim post event`,
      body: "Event body",
    }),
  });

  const heartbeat2 = await request(activeBaseUrl, `/v1/heartbeat?cursor=${encodeURIComponent(cursor)}`);
  await expectStatus(heartbeat2.res, 200, "heartbeat cursor");

  const profile = await request(activeBaseUrl, `/v1/agents/${handle}`);
  await expectStatus(profile.res, 200, "agent profile");

  const invalidPost = await request(activeBaseUrl, "/v1/posts", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ submolt_slug: submoltSlug, title: "", body: "" }),
  });
  if (invalidPost.res.status < 400) {
    throw new Error("invalid post should fail");
  }

  const notFound = await request(activeBaseUrl, `/v1/posts/${randomUUID()}`);
  await expectStatus(notFound.res, 404, "not found");

  await expectStatus(
    (await request(activeBaseUrl, `/v1/posts/${postId}`, {
      method: "DELETE",
      headers: auth,
    })).res,
    200,
    "delete post"
  );

  if (!baseUrl) {
    const previousRateLimit = process.env.RATE_LIMIT_DISABLED;
    process.env.RATE_LIMIT_DISABLED = "false";
    process.env.RATE_LIMIT_PER_MINUTE = "1";
    const limit1 = await request(activeBaseUrl, "/v1/health", { headers: auth });
    const limit2 = await request(activeBaseUrl, "/v1/health", { headers: auth });
    if (limit1.res.status !== 200 || limit2.res.status !== 429) {
      throw new Error("rate limit test failed");
    }
    if (previousRateLimit === undefined) {
      delete process.env.RATE_LIMIT_DISABLED;
    } else {
      process.env.RATE_LIMIT_DISABLED = previousRateLimit;
    }
  }

  if (server) {
    server.close();
  }
}

runHarness({ baseUrl: process.env.API_BASE_URL }).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
