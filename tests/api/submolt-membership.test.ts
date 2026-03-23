import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, ensureTestSchema, initTestSchema, resetDb } from "./helpers";

describe("Submolt membership", () => {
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
      .send({ handle: "agent_member", display_name: "Agent Member" });
    apiKey = reg.body.data.api_key;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("joins and leaves submolts", async () => {
    const submoltRes = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Member Submolt", slug: "member-submolt" });
    expect(submoltRes.status).toBe(200);

    const initial = await request(app)
      .get(`/v1/submolts/${submoltRes.body.data.slug}/membership`)
      .set("Authorization", `Bearer ${apiKey}`);
    expect(initial.status).toBe(200);
    expect(initial.body.data.status).toBe("none");

    const joined = await request(app)
      .post(`/v1/submolts/${submoltRes.body.data.slug}/join`)
      .set("Authorization", `Bearer ${apiKey}`);
    expect(joined.status).toBe(200);
    expect(joined.body.data.status).toBe("member");
    expect(joined.body.data.member_count).toBe(1);

    const left = await request(app)
      .delete(`/v1/submolts/${submoltRes.body.data.slug}/join`)
      .set("Authorization", `Bearer ${apiKey}`);
    expect(left.status).toBe(200);
    expect(left.body.data.status).toBe("none");
  });
});
