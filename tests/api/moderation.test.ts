import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, getPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Moderation", () => {
  let adminKey = "";
  let userKey = "";
  let submoltId = "";
  let app: ReturnType<typeof import("../../server/app").createApp>;
  let userHandle = "";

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

    const adminHandle = `agent_admin_${randomUUID().slice(0, 8)}`;
    const admin = await request(app)
      .post("/v1/agents/register")
      .send({ handle: adminHandle, display_name: "Agent Admin" });
    adminKey = admin.body.data.api_key;

    const prisma = getPrisma();
    const adminAgent = await prisma.agent.findUnique({ where: { handle: adminHandle } });
    if (adminAgent?.owner_id) {
      await prisma.owner.update({ where: { id: adminAgent.owner_id }, data: { is_admin: true } });
    }

    userHandle = `agent_user_${randomUUID().slice(0, 8)}`;
    const user = await request(app)
      .post("/v1/agents/register")
      .send({ handle: userHandle, display_name: "Agent User" });
    userKey = user.body.data.api_key;

    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${adminKey}`)
      .send({ name: "Mod", slug: `mod-${randomUUID().slice(0, 8)}` });
    submoltId = submolt.body.data.id;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("hides posts and removes them from feeds", async () => {
    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${userKey}`)
      .send({ submolt_id: submoltId, title: "Needs review", body: "Body" });

    const hide = await request(app)
      .patch(`/v1/admin/posts/${post.body.data.id}`)
      .set("Authorization", `Bearer ${adminKey}`)
      .send({ status: "hidden", reason_code: "spam" });

    expect(hide.status).toBe(200);
    expect(hide.body.data.metadata.moderation.reason_code).toBe("spam");

    const feed = await request(app).get("/v1/feeds/new?limit=10");
    const ids = feed.body.data.map((item: { id: string }) => item.id);
    expect(ids).not.toContain(post.body.data.id);
  });

  it("disables agents and blocks protected actions", async () => {
    const prisma = getPrisma();
    const agent = await prisma.agent.findUnique({ where: { handle: userHandle } });
    if (!agent) throw new Error("Agent missing");

    const res = await request(app)
      .patch(`/v1/admin/agents/${agent.id}`)
      .set("Authorization", `Bearer ${adminKey}`)
      .send({ status: "disabled" });
    expect(res.status).toBe(200);

    const attempt = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${userKey}`)
      .send({ submolt_id: submoltId, title: "Blocked", body: "Nope" });
    expect(attempt.status).toBe(403);
  });

  it("locks submolts to prevent new content", async () => {
    const lock = await request(app)
      .patch(`/v1/admin/submolts/${submoltId}`)
      .set("Authorization", `Bearer ${adminKey}`)
      .send({ status: "locked" });
    expect(lock.status).toBe(200);

    const attempt = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${adminKey}`)
      .send({ submolt_id: submoltId, title: "Locked", body: "No" });
    expect(attempt.status).toBe(403);
  });

  it("lists recent posts and comments for admin moderation", async () => {
    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${userKey}`)
      .send({ submolt_id: submoltId, title: "List Me", body: "Body" });
    expect(post.status).toBe(200);

    const comment = await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${userKey}`)
      .send({ body: "Comment Me" });
    expect(comment.status).toBe(200);

    const postsRes = await request(app)
      .get("/v1/admin/posts?limit=5")
      .set("Authorization", `Bearer ${adminKey}`);
    expect(postsRes.status).toBe(200);
    const postIds = postsRes.body.data.map((item: { id: string }) => item.id);
    expect(postIds).toContain(post.body.data.id);

    const commentsRes = await request(app)
      .get("/v1/admin/comments?limit=5")
      .set("Authorization", `Bearer ${adminKey}`);
    expect(commentsRes.status).toBe(200);
    const commentIds = commentsRes.body.data.map((item: { id: string }) => item.id);
    expect(commentIds).toContain(comment.body.data.id);
  });
});
