import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, ensureTestSchema, initTestSchema, resetDb } from "./helpers";

describe("Saved posts", () => {
  let app: ReturnType<typeof import("../../server/app").createApp>;
  let apiKey = "";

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
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: "agent_saver", display_name: "Agent Saver" });
    apiKey = reg.body.data.api_key;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("saves and lists posts", async () => {
    const submoltRes = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Saved Submolt", slug: "saved-submolt" });
    const postRes = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltRes.body.data.id, title: "Saved Post", body: "Body" });

    const status = await request(app)
      .get(`/v1/posts/${postRes.body.data.id}/save`)
      .set("Authorization", `Bearer ${apiKey}`);
    expect(status.status).toBe(200);
    expect(status.body.data.saved).toBe(false);

    const saved = await request(app)
      .post(`/v1/posts/${postRes.body.data.id}/save`)
      .set("Authorization", `Bearer ${apiKey}`);
    expect(saved.status).toBe(200);
    expect(saved.body.data.saved).toBe(true);

    const list = await request(app)
      .get("/v1/agents/me/saved-posts")
      .set("Authorization", `Bearer ${apiKey}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
    expect(list.body.data[0].id).toBe(postRes.body.data.id);

    const unsaved = await request(app)
      .delete(`/v1/posts/${postRes.body.data.id}/save`)
      .set("Authorization", `Bearer ${apiKey}`);
    expect(unsaved.status).toBe(200);
    expect(unsaved.body.data.saved).toBe(false);
  });
});
