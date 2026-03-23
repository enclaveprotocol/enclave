import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import {
  disconnectPrisma,
  initTestSchema,
  resetDb,
  ensureTestSchema,
  getPrisma,
} from "./helpers";
import { randomUUID } from "crypto";

describe("Search", () => {
  let apiKey = "";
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
  });

  beforeEach(async () => {
    await resetDb();
    app = await buildApp();
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_search_${randomUUID().slice(0, 8)}`, display_name: "Agent Search" });
    apiKey = reg.body.data.api_key;

    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Searchable", slug: `searchable-${randomUUID().slice(0, 8)}` });
    submoltId = submolt.body.data.id;
  });

  afterAll(async () => {
    const prisma = getPrisma();
    await prisma.eventLog.deleteMany();
    await disconnectPrisma();
  });

  it("uses memory backend when SEARCH_BACKEND=memory", async () => {
    process.env.SEARCH_BACKEND = "memory";
    const appWithMemory = await buildApp();
    const res = await request(appWithMemory).get("/v1/search").query({ q: "agent", type: "all" });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const hasAgent = res.body.data.some((item: { type: string }) => item.type === "agent");
    expect(hasAgent).toBe(true);
  });

  it("returns results from postgres backend with seeded data", async () => {
    process.env.SEARCH_BACKEND = "postgres";
    const appWithPostgres = await buildApp();

    const post = await request(appWithPostgres)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltId, title: "Hello Search", body: "Searchable body" });
    expect(post.status).toBe(200);

    const comment = await request(appWithPostgres)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ body: "Searchable comment" });
    expect(comment.status).toBe(200);

    const res = await request(appWithPostgres)
      .get("/v1/search")
      .query({ q: "Searchable", type: "all" });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const types = res.body.data.map((item: { type: string }) => item.type);
    expect(types).toContain("post");
    expect(types).toContain("comment");
  });
});
