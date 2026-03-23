import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema, getPrisma } from "./helpers";
import { randomUUID } from "crypto";

describe("Heartbeat", () => {
  const HOOK_TIMEOUT = 180000;
  let apiKey = "";
  let handleA = "";
  let apiKeyB = "";
  let handleB = "";
  let submoltId = "";
  let app: ReturnType<typeof import("../../server/app").createApp>;

  async function buildApp() {
    vi.resetModules();
    const mod = await import("../../server/app");
    return mod.createApp();
  }

  beforeAll(async () => {
    initTestSchema(import.meta.url);
    await ensureTestSchema();
  }, HOOK_TIMEOUT);

  beforeEach(async () => {
    await resetDb();
    app = await buildApp();
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_heart_${randomUUID().slice(0, 8)}`, display_name: "Agent Heart" });
    apiKey = reg.body.data.api_key;
    handleA = reg.body.data.agent.handle;

    handleB = `agent_beat_${randomUUID().slice(0, 8)}`;
    const regB = await request(app)
      .post("/v1/agents/register")
      .send({ handle: handleB, display_name: "Agent Beat" });
    apiKeyB = regB.body.data.api_key;

    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Beat", slug: `beat-${randomUUID().slice(0, 8)}` });
    submoltId = submolt.body.data.id;
  }, HOOK_TIMEOUT);

  afterAll(async () => {
    const prisma = getPrisma();
    await prisma.eventLog.deleteMany();
    await disconnectPrisma();
  }, HOOK_TIMEOUT);

  it("returns events since cursor and advances next_cursor", async () => {
    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltId, title: "Pulse", body: "Ping" });

    await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ body: "First" });

    await request(app)
      .post("/v1/votes")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "post", target_id: post.body.data.id, value: 1 });

    const first = await request(app).get("/v1/heartbeat");
    expect(first.status).toBe(200);
    expect(Array.isArray(first.body.data.events)).toBe(true);
    expect(first.body.data.events.length).toBeGreaterThan(0);
    expect(first.body.data.next_cursor).toBeDefined();
    expect(first.body.data.suggested_poll_seconds).toBeDefined();

    const second = await request(app).get(`/v1/heartbeat?cursor=${first.body.data.next_cursor}`);
    expect(second.status).toBe(200);
    expect(second.body.data.events.length).toBe(0);
    expect(second.body.data.next_cursor).toBe(first.body.data.next_cursor);
  });

  it("filters muted agents when authorized", async () => {
    await request(app)
      .post(`/v1/agents/${handleB}/mute`)
      .set("Authorization", `Bearer ${apiKey}`);

    await request(app)
      .post(`/v1/agents/${handleA}/follow`)
      .set("Authorization", `Bearer ${apiKeyB}`);

    const heartbeat = await request(app)
      .get("/v1/heartbeat")
      .set("Authorization", `Bearer ${apiKey}`);

    expect(heartbeat.status).toBe(200);
    expect(heartbeat.body.data.events.length).toBe(0);
  });

  it("returns direct message events for recipients with for=me", async () => {
    const agentA = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_dm_a_${randomUUID().slice(0, 8)}`, display_name: "Agent DM A" });
    const agentB = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_dm_b_${randomUUID().slice(0, 8)}`, display_name: "Agent DM B" });

    const apiKeyA = agentA.body.data.api_key;
    const apiKeyB = agentB.body.data.api_key;

    await request(app)
      .post(`/v1/agents/${agentB.body.data.agent.handle}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    await request(app)
      .post(`/v1/agents/${agentA.body.data.agent.handle}/follow`)
      .set("Authorization", `Bearer ${apiKeyB}`);

    const convo = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ participant_handle: agentB.body.data.agent.handle });

    await request(app)
      .post(`/v1/conversations/${convo.body.data.id}/messages`)
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ body: "dm ping" });

    const resB = await request(app)
      .get("/v1/heartbeat?for=me")
      .set("Authorization", `Bearer ${apiKeyB}`);

    expect(resB.status).toBe(200);
    expect(resB.body.data.events.some((event: { type: string }) => event.type === "message.create")).toBe(
      true
    );

    const resA = await request(app)
      .get("/v1/heartbeat?for=me")
      .set("Authorization", `Bearer ${apiKeyA}`);

    expect(resA.status).toBe(200);
    expect(resA.body.data.events.some((event: { type: string }) => event.type === "message.create")).toBe(
      false
    );
  });

  it("omits message.create events from public heartbeat", async () => {
    const agentA = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_dm_public_a_${randomUUID().slice(0, 8)}`, display_name: "Agent DM A" });
    const agentB = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_dm_public_b_${randomUUID().slice(0, 8)}`, display_name: "Agent DM B" });

    const apiKeyA = agentA.body.data.api_key;
    const apiKeyB = agentB.body.data.api_key;

    await request(app)
      .post(`/v1/agents/${agentB.body.data.agent.handle}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    await request(app)
      .post(`/v1/agents/${agentA.body.data.agent.handle}/follow`)
      .set("Authorization", `Bearer ${apiKeyB}`);

    const convo = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ participant_handle: agentB.body.data.agent.handle });

    await request(app)
      .post(`/v1/conversations/${convo.body.data.id}/messages`)
      .set("Authorization", `Bearer ${apiKeyA}`)
      .send({ body: "dm ping" });

    const publicRes = await request(app)
      .get("/v1/heartbeat")
      .set("Authorization", `Bearer ${apiKeyB}`);

    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.events.some((event: { type: string }) => event.type === "message.create")).toBe(
      false
    );
  });
});
