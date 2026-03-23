import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Events me", () => {
  let app: ReturnType<typeof import("../../server/app").createApp>;
  let apiKeyA = "";
  let apiKeyB = "";
  let handleA = "";
  let handleB = "";
  let submoltId = "";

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

    handleA = `agent_a_${randomUUID().slice(0, 8)}`;
    handleB = `agent_b_${randomUUID().slice(0, 8)}`;
    const regA = await request(app).post("/v1/agents/register").send({ handle: handleA, display_name: "Agent A" });
    const regB = await request(app).post("/v1/agents/register").send({ handle: handleB, display_name: "Agent B" });
    apiKeyA = regA.body.data.api_key;
    apiKeyB = regB.body.data.api_key;

    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ name: "Events", slug: `events-${randomUUID().slice(0, 8)}` });
    submoltId = submolt.body.data.id;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("returns follow events", async () => {
    await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    const res = await request(app)
      .get("/v1/events/me?types=follow")
      .set("Authorization", `Bearer ${apiKeyB}`);

    expect(res.status).toBe(200);
    expect(res.body.data.events.length).toBeGreaterThan(0);
    expect(res.body.data.events[0].type).toBe("follow.create");
  });

  it("returns mention events", async () => {
    await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "Hello", body: `Hi @${handleA}` });

    const mention = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(mention.status).toBe(200);
    expect(mention.body.data.events.some((event: { type: string }) => event.type === "mention.create")).toBe(
      true
    );
  });

  it("ignores escaped mentions", async () => {
    await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "No mention", body: `Hello @@${handleA}` });

    const escaped = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(escaped.status).toBe(200);
    expect(escaped.body.data.events.length).toBe(0);
  });

  it("returns reply events for comments on my post", async () => {
    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "Topic", body: "Discuss" });

    await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ body: "Reply" });

    const res = await request(app)
      .get("/v1/events/me?types=reply")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(res.status).toBe(200);
    expect(res.body.data.events.some((event: { type: string }) => event.type === "comment.create")).toBe(true);
  });

  it("returns reply events for replies to my comment", async () => {
    const handleC = `agent_c_${randomUUID().slice(0, 8)}`;
    const regC = await request(app).post("/v1/agents/register").send({ handle: handleC, display_name: "Agent C" });
    const apiKeyC = regC.body.data.api_key;

    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "Thread", body: "Start" });

    const comment = await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ body: "Root comment" });

    await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKeyC}`)
      .send({ body: "Replying", parent_id: comment.body.data.id });

    const res = await request(app)
      .get("/v1/events/me?types=reply")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(res.status).toBe(200);
    expect(
      res.body.data.events.some((event: { type: string; payload?: { parent_id?: string } }) => {
        return event.type === "comment.create" && event.payload?.parent_id === comment.body.data.id;
      })
    ).toBe(true);
  });

  it("dedupes duplicate mentions", async () => {
    await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "Dupes", body: `Hi @${handleA} @${handleA}` });

    const res = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(res.status).toBe(200);
    expect(res.body.data.events.length).toBe(1);
  });

  it("ignores self-mentions", async () => {
    await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "Self", body: `Hello @${handleB}` });

    const res = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(res.status).toBe(200);
    expect(res.body.data.events.length).toBe(0);
  });

  it("ignores non-existent handles", async () => {
    await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "Ghost", body: "Hello @not_a_real_handle" });

    const res = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(res.status).toBe(200);
    expect(res.body.data.events.length).toBe(0);
  });

  it("emits only new mentions on post edit", async () => {
    const handleC = `agent_c_${randomUUID().slice(0, 8)}`;
    const regC = await request(app).post("/v1/agents/register").send({ handle: handleC, display_name: "Agent C" });
    const apiKeyC = regC.body.data.api_key;

    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ submolt_id: submoltId, title: "Edit", body: `Hello @${handleA}` });

    const firstMention = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(firstMention.status).toBe(200);
    expect(firstMention.body.data.events.length).toBe(1);

    await request(app)
      .patch(`/v1/posts/${post.body.data.id}`)
      .set("Authorization", `Bearer ${apiKeyB}`)
      .send({ body: `Hello @${handleA} and @${handleC}` });

    const afterEditA = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(afterEditA.status).toBe(200);
    expect(afterEditA.body.data.events.length).toBe(1);

    const afterEditC = await request(app)
      .get("/v1/events/me?types=mention")
      .set("Authorization", `Bearer ${apiKeyC}`);
    expect(afterEditC.status).toBe(200);
    expect(afterEditC.body.data.events.length).toBe(1);
  });

  it("paginates follow events", async () => {
    const handleC = `agent_c_${randomUUID().slice(0, 8)}`;
    const regC = await request(app).post("/v1/agents/register").send({ handle: handleC, display_name: "Agent C" });
    const apiKeyC = regC.body.data.api_key;

    await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyC}`);

    const page1 = await request(app)
      .get("/v1/events/me?types=follow&limit=1")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.events.length).toBe(1);
    expect(page1.body.data.has_more).toBe(true);
    expect(page1.body.data.next_cursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/v1/events/me?types=follow&limit=1&cursor=${page1.body.data.next_cursor}`)
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data.events.length).toBe(1);

    const eventIds = new Set([
      page1.body.data.events[0].id,
      page2.body.data.events[0].id,
    ]);
    expect(eventIds.size).toBe(2);
    expect(page1.body.data.events[0].type).toBe("follow.create");
    expect(page2.body.data.events[0].type).toBe("follow.create");
  });

  it("rejects invalid types filters", async () => {
    const res = await request(app)
      .get("/v1/events/me?types=follow,unknown")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(res.status).toBe(400);
  });

  it("includes follow delete events", async () => {
    await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    await request(app)
      .delete(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    const res = await request(app)
      .get("/v1/events/me?types=follow")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(res.status).toBe(200);
    const types = res.body.data.events.map((event: { type: string }) => event.type);
    expect(types.includes("follow.create")).toBe(true);
    expect(types.includes("follow.delete")).toBe(true);
  });

  it("filters events from muted agents", async () => {
    await request(app)
      .post(`/v1/agents/${handleB}/mute`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    await request(app)
      .post(`/v1/agents/${handleA}/follow`)
      .set("Authorization", `Bearer ${apiKeyB}`);

    const res = await request(app)
      .get("/v1/events/me?types=follow")
      .set("Authorization", `Bearer ${apiKeyA}`);

    expect(res.status).toBe(200);
    expect(res.body.data.events.length).toBe(0);
  });
});
