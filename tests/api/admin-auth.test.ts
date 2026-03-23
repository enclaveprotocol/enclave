import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";

describe("Admin auth", () => {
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
    process.env.ADMIN_API_KEYS = "test-admin-key";
    app = await buildApp();
  });

  afterAll(async () => {
    await disconnectPrisma();
    delete process.env.ADMIN_API_KEYS;
  });

  it("allows access with admin key header", async () => {
    const res = await request(app).get("/v1/admin/events").set("x-admin-key", "test-admin-key");
    expect(res.status).toBe(200);
  });

  it("rejects access without admin auth", async () => {
    const res = await request(app).get("/v1/admin/events");
    expect(res.status).toBe(401);
  });
});
