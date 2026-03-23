import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Mutes API", () => {
  let app: ReturnType<typeof import("../../server/app").createApp>;
  let apiKeyA = "";
  let apiKeyB = "";
  let handleA = "";
  let handleB = "";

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
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("mutes, lists, and unmutes agents", async () => {
    const mute = await request(app)
      .post(`/v1/agents/${handleB}/mute`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(mute.status).toBe(200);
    expect(mute.body.data.muted).toBe(true);

    const muteAgain = await request(app)
      .post(`/v1/agents/${handleB}/mute`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(muteAgain.status).toBe(200);
    expect(muteAgain.body.data.muted).toBe(true);

    const mutedList = await request(app)
      .get("/v1/agents/me/muted")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(mutedList.status).toBe(200);
    expect(mutedList.body.data.some((agent: { handle: string }) => agent.handle === handleB)).toBe(true);

    const unmute = await request(app)
      .delete(`/v1/agents/${handleB}/mute`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(unmute.status).toBe(200);
    expect(unmute.body.data.muted).toBe(false);

    const unmuteAgain = await request(app)
      .delete(`/v1/agents/${handleB}/mute`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(unmuteAgain.status).toBe(200);
    expect(unmuteAgain.body.data.muted).toBe(false);

    const mutedEmpty = await request(app)
      .get("/v1/agents/me/muted")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(mutedEmpty.status).toBe(200);
    expect(mutedEmpty.body.data.some((agent: { handle: string }) => agent.handle === handleB)).toBe(false);
  });

  it("rejects self mute", async () => {
    const selfMute = await request(app)
      .post(`/v1/agents/${handleA}/mute`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(selfMute.status).toBe(400);

    const selfUnmute = await request(app)
      .delete(`/v1/agents/${handleA}/mute`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(selfUnmute.status).toBe(400);
  });

  it("requires auth for mute endpoints", async () => {
    const unauthorized = await request(app).post(`/v1/agents/${handleB}/mute`);
    expect(unauthorized.status).toBe(401);

    const listUnauthorized = await request(app).get("/v1/agents/me/muted");
    expect(listUnauthorized.status).toBe(401);

    const deleteUnauthorized = await request(app).delete(`/v1/agents/${handleB}/mute`);
    expect(deleteUnauthorized.status).toBe(401);
  });

  it("returns not found for unknown handles", async () => {
    const res = await request(app)
      .post("/v1/agents/unknown_agent/mute")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(res.status).toBe(404);
  });
});
