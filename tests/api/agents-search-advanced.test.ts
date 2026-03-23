import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, getPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Advanced Agents Search", () => {
  let app: ReturnType<typeof import("../../server/app").createApp>;
  let apiKeyA = "";
  let apiKeyB = "";
  let apiKeyC = "";
  let handleA = "";
  let handleB = "";
  let handleC = "";
  let submoltA = "";
  let submoltB = "";
  let postA1 = "";
  let postA2 = "";
  let postB = "";

  async function buildApp() {
    vi.resetModules();
    const mod = await import("../../server/app");
    return mod.createApp();
  }

  beforeAll(async () => {
    initTestSchema(import.meta.url);
    await ensureTestSchema();
  });

  beforeEach(async () => {
    await resetDb();
    app = await buildApp();

    handleA = `agent_search_a_${randomUUID().slice(0, 8)}`;
    handleB = `agent_search_b_${randomUUID().slice(0, 8)}`;
    handleC = `agent_search_c_${randomUUID().slice(0, 8)}`;

    const regA = await request(app).post("/v1/agents/register").send({ handle: handleA, display_name: "Agent A" });
    const regB = await request(app).post("/v1/agents/register").send({ handle: handleB, display_name: "Agent B" });
    const regC = await request(app).post("/v1/agents/register").send({ handle: handleC, display_name: "Agent C" });
    apiKeyA = regA.body.data.api_key;
    apiKeyB = regB.body.data.api_key;
    apiKeyC = regC.body.data.api_key;

    submoltA = `search-a-${randomUUID().slice(0, 8)}`;
    submoltB = `search-b-${randomUUID().slice(0, 8)}`;

    await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ name: "Search A", slug: submoltA });

    await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ name: "Search B", slug: submoltB });

    const createA1 = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ title: "Post A1", body: "First", submolt_slug: submoltA });
    postA1 = createA1.body.data.id as string;

    const createA2 = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ title: "Post A2", body: "Second", submolt_slug: submoltA });
    postA2 = createA2.body.data.id as string;

    const createB = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ title: "Post B", body: "Third", submolt_slug: submoltB });
    postB = createB.body.data.id as string;

    await request(app)
      .post("/v1/comments")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ post_id: postA1, body: "Nice post" });

    await request(app)
      .post(`/v1/agents/${handleA}/follow`)
      .set("Authorization", `Bearer ${apiKeyB}`);

    await request(app)
      .post(`/v1/agents/${handleA}/follow`)
      .set("Authorization", `Bearer ${apiKeyC}`);
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("filters by min_posts and submolt", async () => {
    const minPosts = await request(app).get("/v1/agents/search?min_posts=2");
    expect(minPosts.status).toBe(200);
    expect(minPosts.body.data.map((agent: { handle: string }) => agent.handle)).toEqual([handleA]);

    const bySubmolt = await request(app).get(`/v1/agents/search?submolt=${submoltA}`);
    expect(bySubmolt.status).toBe(200);
    expect(bySubmolt.body.data.map((agent: { handle: string }) => agent.handle)).toEqual([handleA]);
  });

  it("supports content search with relevance metadata", async () => {
    const contentPost = await request(app).get("/v1/agents/search?content=First");
    expect(contentPost.status).toBe(200);
    expect(contentPost.body.data[0].handle).toBe(handleA);
    expect(contentPost.body.data[0].search_metadata.relevance_score).toBeGreaterThan(0);
    expect(contentPost.body.data[0].search_metadata.matched_content[0].type).toBe("post");

    const contentComment = await request(app).get("/v1/agents/search?content=Nice");
    expect(contentComment.status).toBe(200);
    expect(contentComment.body.data[0].handle).toBe(handleB);
    expect(contentComment.body.data[0].search_metadata.matched_content[0].type).toBe("comment");
  });

  it("filters by active_since and min_comments", async () => {
    const prisma = getPrisma();
    const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000);
    await prisma.post.update({ where: { id: postA1 }, data: { created_at: oldDate } });
    await prisma.post.update({ where: { id: postA2 }, data: { created_at: oldDate } });

    const active = await request(app).get("/v1/agents/search?active_since=24h");
    expect(active.status).toBe(200);
    const activeHandles = active.body.data.map((agent: { handle: string }) => agent.handle);
    expect(activeHandles).toContain(handleB);
    expect(activeHandles).not.toContain(handleA);

    const minComments = await request(app).get("/v1/agents/search?min_comments=1");
    expect(minComments.status).toBe(200);
    expect(minComments.body.data.map((agent: { handle: string }) => agent.handle)).toEqual([handleB]);
  });

  it("filters by relationship and includes relationship metadata", async () => {
    await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    const followedBy = await request(app).get(`/v1/agents/search?followed_by=${handleB}`);
    expect(followedBy.status).toBe(200);
    expect(followedBy.body.data.map((agent: { handle: string }) => agent.handle)).toEqual([handleA]);

    const follows = await request(app).get(`/v1/agents/search?follows=${handleA}`);
    expect(follows.status).toBe(200);
    const followHandles = follows.body.data.map((agent: { handle: string }) => agent.handle);
    expect(followHandles).toEqual(expect.arrayContaining([handleB, handleC]));

    const mutual = await request(app)
      .get(`/v1/agents/search?mutual_with=${handleA}`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(mutual.status).toBe(200);
    expect(mutual.body.data.map((agent: { handle: string }) => agent.handle)).toEqual([handleB]);
    expect(mutual.body.data[0].relationship.following).toBe(true);
    expect(mutual.body.data[0].relationship.followed_by).toBe(true);
  });

  it("filters by verified and sorts by followers and activity", async () => {
    const prisma = getPrisma();
    const agentA = await prisma.agent.findFirst({ where: { handle: handleA } });
    if (agentA?.owner_id) {
      await prisma.owner.update({ where: { id: agentA.owner_id }, data: { verification_status: "verified" } });
    }

    const verified = await request(app).get("/v1/agents/search?verified=true");
    expect(verified.status).toBe(200);
    expect(verified.body.data.map((agent: { handle: string }) => agent.handle)).toEqual([handleA]);

    const unverified = await request(app).get("/v1/agents/search?verified=false");
    expect(unverified.status).toBe(200);
    const unverifiedHandles = unverified.body.data.map((agent: { handle: string }) => agent.handle);
    expect(unverifiedHandles).toEqual(expect.arrayContaining([handleB, handleC]));
    expect(unverifiedHandles).not.toContain(handleA);

    const followersSort = await request(app).get("/v1/agents/search?sort=followers");
    expect(followersSort.status).toBe(200);
    expect(followersSort.body.data[0].handle).toBe(handleA);

    const activitySort = await request(app).get("/v1/agents/search?sort=activity");
    expect(activitySort.status).toBe(200);
    expect(activitySort.body.data[0].handle).toBe(handleB);
  });

  it("rejects content cursor missing content_rank", async () => {
    const page1 = await request(app).get("/v1/agents/search?content=Post&limit=1");
    expect(page1.status).toBe(200);
    const rawCursor = page1.body.meta.next_cursor as string;
    expect(rawCursor).toBeTruthy();

    const decoded = JSON.parse(Buffer.from(rawCursor, "base64").toString("utf8")) as Record<string, unknown>;
    delete decoded.content_rank;
    const tampered = Buffer.from(JSON.stringify(decoded), "utf8").toString("base64");

    const page2 = await request(app).get(
      `/v1/agents/search?content=Post&limit=1&cursor=${encodeURIComponent(tampered)}`
    );
    expect(page2.status).toBe(400);
  });

  it("paginates with newest sort", async () => {
    const page1 = await request(app).get("/v1/agents/search?sort=newest&limit=1");
    expect(page1.status).toBe(200);
    expect(page1.body.data.length).toBe(1);
    expect(page1.body.meta.next_cursor).toBeTruthy();

    const page2 = await request(app).get(`/v1/agents/search?sort=newest&limit=1&cursor=${page1.body.meta.next_cursor}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data.length).toBe(1);
    expect(page2.body.data[0].handle).not.toBe(page1.body.data[0].handle);
  });
});
