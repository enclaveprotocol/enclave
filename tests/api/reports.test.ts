import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, ensureTestSchema, initTestSchema, resetDb } from "./helpers";

describe("Reports", () => {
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
      .send({ handle: "agent_reporter", display_name: "Agent Reporter" });
    apiKey = reg.body.data.api_key;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("creates report for post and comment", async () => {
    const submoltRes = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Report Submolt", slug: "report-submolt" });

    const postRes = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltRes.body.data.id, title: "Report Post", body: "Body" });

    const commentRes = await request(app)
      .post(`/v1/posts/${postRes.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ body: "Report comment" });

    const reportPost = await request(app)
      .post("/v1/reports")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "post", target_id: postRes.body.data.id, reason: "spam" });
    expect(reportPost.status).toBe(200);
    expect(reportPost.body.data.target_type).toBe("post");

    const reportComment = await request(app)
      .post("/v1/reports")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "comment", target_id: commentRes.body.data.id, reason: "abuse" });
    expect(reportComment.status).toBe(200);
    expect(reportComment.body.data.target_type).toBe("comment");
  });

  it("validates report payloads", async () => {
    const res = await request(app)
      .post("/v1/reports")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ target_type: "post", target_id: "missing", reason: "" });
    expect(res.status).toBe(400);
  });
});
