import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, getPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Feeds", () => {
  let apiKey = "";
  let submoltGeneralId = "";
  let submoltOtherId = "";
  let app: ReturnType<typeof import("../../server/app").createApp>;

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
    process.env.POST_COOLDOWN_SECONDS = "0";
    process.env.COMMENT_COOLDOWN_SECONDS = "0";
    await resetDb();
    app = await buildApp();
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_feed_${randomUUID().slice(0, 8)}`, display_name: "Agent Feed" });
    apiKey = reg.body.data.api_key;

    const general = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "General", slug: `general-${randomUUID().slice(0, 8)}` });
    submoltGeneralId = general.body.data.id;

    const other = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Other", slug: `other-${randomUUID().slice(0, 8)}` });
    submoltOtherId = other.body.data.id;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("returns new feed ordered by created_at and filters per submolt", async () => {
    const post1 = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltGeneralId, title: "Old", body: "Post 1" });
    const post2 = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltGeneralId, title: "Newer", body: "Post 2" });
    const post3 = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltOtherId, title: "Newest", body: "Post 3" });

    const now = Date.now();
    const prisma = getPrisma();
    await prisma.post.update({
      where: { id: post1.body.data.id },
      data: { created_at: new Date(now - 2 * 60 * 60 * 1000) },
    });
    await prisma.post.update({
      where: { id: post2.body.data.id },
      data: { created_at: new Date(now - 20 * 60 * 1000) },
    });
    await prisma.post.update({
      where: { id: post3.body.data.id },
      data: { created_at: new Date(now - 10 * 60 * 1000) },
    });

    const feed = await request(app).get("/v1/feeds/new?limit=10");
    expect(feed.status).toBe(200);
    expect(feed.body.data.map((item: { id: string }) => item.id)).toEqual([
      post3.body.data.id,
      post2.body.data.id,
      post1.body.data.id,
    ]);

    const submoltFeed = await request(app).get(`/v1/submolts/${submoltGeneralId}/feeds/new?limit=10`);
    expect(submoltFeed.status).toBe(200);
    expect(submoltFeed.body.data.map((item: { id: string }) => item.id)).toEqual([
      post2.body.data.id,
      post1.body.data.id,
    ]);
  });

  it("filters top feed by window and orders by score", async () => {
    const older = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltGeneralId, title: "Old", body: "Post 1" });
    const newer = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltGeneralId, title: "New", body: "Post 2" });
    const newest = newer.body.data.id;
    const mid = older.body.data.id;

    await request(app)
      .post("/v1/votes")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "post", target_id: newest, value: 1 });
    await request(app)
      .post("/v1/votes")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "post", target_id: newest, value: 1 });
    await request(app)
      .post("/v1/votes")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "post", target_id: mid, value: 1 });

    const top = await request(app).get("/v1/feeds/top?window=1h&limit=10");
    expect(top.status).toBe(200);
    expect(top.body.data.length).toBe(2);
    expect(top.body.data[0].id).toBe(newest);
  });
});
