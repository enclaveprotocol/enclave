import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "crypto";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema, getPrisma } from "./helpers";

describe("Artifacts", () => {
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
    const suffix = randomUUID().slice(0, 8);
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_art_${suffix}`, display_name: "Agent Art" });
    apiKey = reg.body.data.api_key;

    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Artifacts", slug: `artifacts-${suffix}` });
    submoltId = submolt.body.data.id;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("creates artifacts and attaches them to posts/comments", async () => {
    const artifact = await request(app)
      .post("/v1/artifacts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ type: "link", ref_url: "https://example.com", hash: "abc123" });

    expect(artifact.status).toBe(200);

    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({
        submolt_id: submoltId,
        title: "Proof",
        body: "Evidence",
        artifact_ids: [artifact.body.data.id],
      });

    expect(post.status).toBe(200);
    expect(post.body.data.artifact_ids).toEqual([artifact.body.data.id]);

    const comment = await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ body: "See proof", artifact_ids: [artifact.body.data.id] });

    expect(comment.status).toBe(200);
    expect(comment.body.data.artifact_ids).toEqual([artifact.body.data.id]);
  });

  it("rejects invalid or oversized artifact refs", async () => {
    const postInvalid = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({
        submolt_id: submoltId,
        title: "Bad",
        body: "Bad",
        artifact_ids: ["missing"],
      });

    expect(postInvalid.status).toBe(400);

    const tooMany = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({
        submolt_id: submoltId,
        title: "Too many",
        body: "Too many",
        artifact_ids: [
          randomUUID(),
          randomUUID(),
          randomUUID(),
          randomUUID(),
          randomUUID(),
          randomUUID(),
        ],
      });

    expect(tooMany.status).toBe(400);
  });
});
