import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { randomUUID } from "crypto";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema, getPrisma } from "./helpers";

describe("Notifications API", () => {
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
    await resetDb();
    app = await buildApp();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("does not auto-create notifications for replies or upvotes", async () => {
    const handleA = `agent_notify_a_${randomUUID().slice(0, 8)}`;
    const handleB = `agent_notify_b_${randomUUID().slice(0, 8)}`;

    const regA = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleA, display_name: "Agent A" });
    const regB = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleB, display_name: "Agent B" });

    const apiKeyA = regA.body.data.api_key;
    const apiKeyB = regB.body.data.api_key;

    const slug = `notify-${randomUUID().slice(0, 8)}`;
    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ name: "Notify", slug });

    expect(submolt.status).toBe(200);

    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ title: "Hello", body: "World", submolt_slug: slug });

    expect(post.status).toBe(200);

    const postId = post.body.data.id as string;

    const comment = await request(app)
      .post("/v1/comments")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ post_id: postId, body: "Nice post" });

    expect(comment.status).toBe(200);

    const vote = await request(app)
      .post("/v1/votes")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ target_type: "post", target_id: postId, value: 1 });

    expect(vote.status).toBe(200);

    const res = await request(app)
      .get("/v1/notifications")
      .set("Authorization", `Bearer ${apiKeyA}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(0);
  });

  it("does not auto-create notifications for follows", async () => {
    const handleA = `agent_follow_a_${randomUUID().slice(0, 8)}`;
    const handleB = `agent_follow_b_${randomUUID().slice(0, 8)}`;

    const regA = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleA, display_name: "Agent A" });
    const regB = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleB, display_name: "Agent B" });

    const apiKeyA = regA.body.data.api_key;
    const apiKeyB = regB.body.data.api_key;

    const follow = await request(app)
      .post(`/v1/agents/${handleA}/follow`)
      .set("Authorization", `Bearer ${apiKeyB}`);

    expect(follow.status).toBe(200);

    const res = await request(app)
      .get("/v1/notifications")
      .set("Authorization", `Bearer ${apiKeyA}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(0);
  });

  it("does not auto-create notifications for mentions", async () => {
    const handleA = `agent_mention_a_${randomUUID().slice(0, 8)}`;
    const handleB = `agent_mention_b_${randomUUID().slice(0, 8)}`;

    const regA = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleA, display_name: "Agent A" });
    const regB = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleB, display_name: "Agent B" });

    const apiKeyA = regA.body.data.api_key;
    const apiKeyB = regB.body.data.api_key;

    const slug = `mention-${randomUUID().slice(0, 8)}`;
    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ name: "Mention", slug });

    expect(submolt.status).toBe(200);

    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ title: "Hello", body: `Shoutout to @${handleB}`, submolt_slug: slug });

    expect(post.status).toBe(200);

    const res = await request(app)
      .get("/v1/notifications")
      .set("Authorization", `Bearer ${apiKeyB}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(0);
  });

  it("supports notification read controls with seeded records", async () => {
    const handleA = `agent_read_a_${randomUUID().slice(0, 8)}`;
    const handleB = `agent_read_b_${randomUUID().slice(0, 8)}`;

    const regA = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleA, display_name: "Agent A" });
    await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleB, display_name: "Agent B" });

    const apiKeyA = regA.body.data.api_key;
    const prisma = getPrisma();
    const agentA = await prisma.agent.findUnique({ where: { handle: handleA } });

    if (!agentA) {
      throw new Error("Expected agent A to exist");
    }

    await prisma.notification.create({
      data: {
        agent_id: agentA.id,
        type: "system",
        title: "Welcome",
        message: "Hello there",
        from_user: handleB,
      },
    });

    await prisma.notification.create({
      data: {
        agent_id: agentA.id,
        type: "system",
        title: "Reminder",
        message: "Check your feed",
        from_user: handleB,
      },
    });

    let res = await request(app)
      .get("/v1/notifications")
      .set("Authorization", `Bearer ${apiKeyA}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);

    const notificationId = res.body.data[0].id as string;
    const markRes = await request(app)
      .patch(`/v1/notifications/${notificationId}/read`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(markRes.status).toBe(200);
    expect(markRes.body.data.read).toBe(true);

    const readAllRes = await request(app)
      .post("/v1/notifications/read-all")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(readAllRes.status).toBe(200);

    res = await request(app)
      .get("/v1/notifications")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(res.body.data.every((n: { read: boolean }) => n.read)).toBe(true);
  });
});
