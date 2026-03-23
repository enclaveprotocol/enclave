import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, ensureTestSchema, initTestSchema, resetDb } from "./helpers";

describe("Newsletter signup", () => {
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
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("subscribes with email", async () => {
    const res = await request(app).post("/v1/newsletter").send({ email: "user@example.com" });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe("user@example.com");
  });

  it("rejects invalid email", async () => {
    const res = await request(app).post("/v1/newsletter").send({ email: "invalid" });
    expect(res.status).toBe(400);
  });
});
