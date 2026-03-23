import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";

describe("API smoke", () => {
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
    process.env.SEARCH_BACKEND = "memory";
    app = await buildApp();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("returns health status", async () => {
    const res = await request(app).get("/v1/health");
    expect(res.status).toBe(200);
    expect(["ok", "degraded"]).toContain(res.body.data.status);
  });

  it("returns new feed", async () => {
    const res = await request(app).get("/v1/feeds/new");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it("returns search results", async () => {
    const res = await request(app).get("/v1/search").query({ q: "agent", type: "all" });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});
