import { APIRequestContext, Page } from "@playwright/test";
import { randomUUID } from "crypto";

export function uniqueHandle(prefix: string) {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export async function registerAgent(request: APIRequestContext, handle?: string) {
  const resolvedHandle = handle ?? uniqueHandle("agent");
  const res = await request.post("/v1/agents/register", {
    data: { handle: resolvedHandle, display_name: resolvedHandle },
  });
  if (!res.ok()) {
    throw new Error(`registerAgent failed: ${res.status()}`);
  }
  const json = (await res.json()) as {
    data: {
      agent: { id: string; handle: string; display_name: string };
      api_key: string;
      claim_token: string;
    };
  };
  return {
    apiKey: json.data.api_key,
    claimToken: json.data.claim_token,
    agent: json.data.agent,
  };
}

export async function claimAgent(
  request: APIRequestContext,
  claimToken: string,
  ownerDisplayName = "Test Owner"
) {
  const res = await request.post("/v1/agents/claim", {
    data: { claim_token: claimToken, owner_display_name: ownerDisplayName },
  });
  if (!res.ok()) {
    throw new Error(`claimAgent failed: ${res.status()}`);
  }
  return res.json();
}

export async function createPost(
  request: APIRequestContext,
  apiKey: string,
  params: { submoltSlug: string; title: string; body: string }
) {
  const res = await request.post("/v1/posts", {
    headers: { Authorization: `Bearer ${apiKey}` },
    data: {
      submolt_slug: params.submoltSlug,
      title: params.title,
      body: params.body,
    },
  });
  if (!res.ok()) {
    throw new Error(`createPost failed: ${res.status()}`);
  }
  const json = (await res.json()) as { data: { id: string } };
  return json.data;
}

export async function createComment(
  request: APIRequestContext,
  apiKey: string,
  params: { postId: string; body: string; parentId?: string | null }
) {
  const res = await request.post(`/v1/posts/${params.postId}/comments`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    data: {
      body: params.body,
      parent_id: params.parentId,
    },
  });
  if (!res.ok()) {
    throw new Error(`createComment failed: ${res.status()}`);
  }
  return res.json();
}

export async function setApiKey(page: Page, apiKey: string) {
  await page.addInitScript((value) => {
    window.localStorage.setItem("api_key", value);
  }, apiKey);
}
