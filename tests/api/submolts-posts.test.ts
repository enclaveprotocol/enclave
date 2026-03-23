import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Submolts and Posts", () => {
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
      .send({ handle: `agent_core_${randomUUID().slice(0, 8)}`, display_name: "Agent Core" });
    apiKey = reg.body.data.api_key;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("creates and lists submolts with cursor pagination", async () => {
    const create = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "General", slug: `general-${randomUUID().slice(0, 8)}` });
    expect(create.status).toBe(200);

    const list = await request(app).get("/v1/submolts?limit=1");
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
    expect(list.body.meta.next_cursor).toBeDefined();
  });

  it("creates and lists posts", async () => {
    const submoltCreate = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "General", slug: `general-${randomUUID().slice(0, 8)}` });
    expect(submoltCreate.status).toBe(200);

    const create = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltCreate.body.data.id, title: "Hello", body: "World" });

    expect(create.status).toBe(200);

    const list = await request(app).get("/v1/posts?limit=1");
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
    expect(list.body.meta.next_cursor).toBeDefined();
  });
});
