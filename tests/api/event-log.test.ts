import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, getPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Event log", () => {
  let app: ReturnType<typeof import("../../server/app").createApp>;
  let apiKey = "";
  let adminHandle = "";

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
    adminHandle = `agent_admin_${randomUUID().slice(0, 8)}`;
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: adminHandle, display_name: "Agent Admin" });
    apiKey = reg.body.data.api_key;

    const prisma = getPrisma();
    const agent = await prisma.agent.findUnique({ where: { handle: adminHandle } });
    if (agent?.owner_id) {
      await prisma.owner.update({ where: { id: agent.owner_id }, data: { is_admin: true } });
    }
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("records core create events and allows admin listing", async () => {
    const submoltRes = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "General Events", slug: "general-events" });
    expect(submoltRes.status).toBe(200);

    const postRes = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltRes.body.data.id, title: "Hello", body: "World" });
    expect(postRes.status).toBe(200);

    const commentRes = await request(app)
      .post(`/v1/posts/${postRes.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ body: "First!" });
    expect(commentRes.status).toBe(200);

    const voteRes = await request(app)
      .post("/v1/votes")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "post", target_id: postRes.body.data.id, value: 1 });
    expect(voteRes.status).toBe(200);

    const events = await request(app)
      .get("/v1/admin/events")
      .set("Authorization", `Bearer ${apiKey}`);

    expect(events.status).toBe(200);
    const types = events.body.data.map((event: { type: string }) => event.type);
    expect(types).toContain("submolt.create");
    expect(types).toContain("post.create");
    expect(types).toContain("comment.create");
    expect(types).toContain("vote.create");
  });

  it("rejects non-admin access", async () => {
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_user_${randomUUID().slice(0, 8)}`, display_name: "Agent User" });

    const res = await request(app)
      .get("/v1/admin/events")
      .set("Authorization", `Bearer ${reg.body.data.api_key}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });
});
