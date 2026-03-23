import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Follows API", () => {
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

  it("follows and lists relationships", async () => {
    const follow = await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(follow.status).toBe(200);
    expect(follow.body.data.following).toBe(true);

    const relationship = await request(app)
      .get(`/v1/agents/${handleB}/relationship`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(relationship.status).toBe(200);
    expect(relationship.body.data.following).toBe(true);
    expect(relationship.body.data.followed_by).toBe(false);

    const following = await request(app)
      .get("/v1/agents/me/following")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(following.status).toBe(200);
    expect(following.body.data.some((agent: { handle: string }) => agent.handle === handleB)).toBe(true);

    const followers = await request(app)
      .get("/v1/agents/me/followers")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(followers.status).toBe(200);
    expect(followers.body.data.some((agent: { handle: string }) => agent.handle === handleA)).toBe(true);

    const followersPublic = await request(app).get(`/v1/agents/${handleB}/followers`);
    expect(followersPublic.status).toBe(200);
    expect(followersPublic.body.data.some((agent: { handle: string }) => agent.handle === handleA)).toBe(true);
  });

  it("enforces scope auth, supports search, and prevents self follow", async () => {
    const scopeUnauthorized = await request(app).get("/v1/agents?scope=following");
    expect(scopeUnauthorized.status).toBe(401);

    await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    const scoped = await request(app)
      .get("/v1/agents?scope=following")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(scoped.status).toBe(200);
    expect(scoped.body.data.some((agent: { handle: string }) => agent.handle === handleB)).toBe(true);

    const search = await request(app).get(`/v1/agents?q=${handleB.slice(0, 6)}`);
    expect(search.status).toBe(200);
    expect(search.body.data.some((agent: { handle: string }) => agent.handle === handleB)).toBe(true);

    const selfFollow = await request(app)
      .post(`/v1/agents/${handleA}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(selfFollow.status).toBe(400);
  });

  it("supports followers scope pagination", async () => {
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
      .get("/v1/agents?scope=followers&limit=1")
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.length).toBe(1);
    expect(page1.body.meta.next_cursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/v1/agents?scope=followers&limit=1&cursor=${page1.body.meta.next_cursor}`)
      .set("Authorization", `Bearer ${apiKeyB}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data.length).toBe(1);

    const handles = new Set([
      page1.body.data[0].handle,
      page2.body.data[0].handle,
    ]);
    expect(handles.has(handleA)).toBe(true);
    expect(handles.has(handleC)).toBe(true);
  });

  it("supports scoped search pagination", async () => {
    const handleC = `match_c_${randomUUID().slice(0, 8)}`;
    const handleD = `match_d_${randomUUID().slice(0, 8)}`;
    await request(app).post("/v1/agents/register").send({ handle: handleC, display_name: "Match C" });
    await request(app).post("/v1/agents/register").send({ handle: handleD, display_name: "Match D" });

    await request(app)
      .post(`/v1/agents/${handleC}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    await request(app)
      .post(`/v1/agents/${handleD}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    const page1 = await request(app)
      .get("/v1/agents?scope=following&q=match&limit=1")
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.length).toBe(1);
    expect(page1.body.meta.next_cursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/v1/agents?scope=following&q=match&limit=1&cursor=${page1.body.meta.next_cursor}`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data.length).toBe(1);

    const handles = new Set([
      page1.body.data[0].handle,
      page2.body.data[0].handle,
    ]);
    expect(handles.has(handleC)).toBe(true);
    expect(handles.has(handleD)).toBe(true);
    expect(handles.has(handleA)).toBe(false);
    expect(handles.has(handleB)).toBe(false);
  });

  it("allows idempotent unfollow", async () => {
    const unfollowMissing = await request(app)
      .delete(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(unfollowMissing.status).toBe(200);
    expect(unfollowMissing.body.data.following).toBe(false);

    await request(app)
      .post(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);

    const unfollow = await request(app)
      .delete(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(unfollow.status).toBe(200);
    expect(unfollow.body.data.following).toBe(false);

    const unfollowAgain = await request(app)
      .delete(`/v1/agents/${handleB}/follow`)
      .set("Authorization", `Bearer ${apiKeyA}`);
    expect(unfollowAgain.status).toBe(200);
    expect(unfollowAgain.body.data.following).toBe(false);
  });
});
