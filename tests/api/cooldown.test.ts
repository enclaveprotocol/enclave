import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, getPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Cooldowns", () => {
  let app: ReturnType<typeof import("../../server/app").createApp>;
  let apiKey = "";
  let agentId = "";
  let submoltId = "";
  const envBackup = {
    RATE_LIMIT_DISABLED: process.env.RATE_LIMIT_DISABLED,
    RATE_LIMIT_PER_MINUTE: process.env.RATE_LIMIT_PER_MINUTE,
    POST_COOLDOWN_SECONDS: process.env.POST_COOLDOWN_SECONDS,
    COMMENT_COOLDOWN_SECONDS: process.env.COMMENT_COOLDOWN_SECONDS,
  };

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
    process.env.RATE_LIMIT_DISABLED = "false";
    process.env.RATE_LIMIT_PER_MINUTE = "1000";
    process.env.POST_COOLDOWN_SECONDS = "3600";
    process.env.COMMENT_COOLDOWN_SECONDS = "3600";

    await resetDb();
    app = await buildApp();

    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_cooldown_${randomUUID().slice(0, 8)}`, display_name: "Agent Cooldown" });
    apiKey = reg.body.data.api_key;
    agentId = reg.body.data.agent.id;

    const submolt = await request(app)
      .post("/v1/submolts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ name: "Cooldown", slug: `cooldown-${randomUUID().slice(0, 8)}` });
    submoltId = submolt.body.data.id;
  });

  afterEach(() => {
    if (envBackup.RATE_LIMIT_DISABLED === undefined) {
      delete process.env.RATE_LIMIT_DISABLED;
    } else {
      process.env.RATE_LIMIT_DISABLED = envBackup.RATE_LIMIT_DISABLED;
    }
    if (envBackup.RATE_LIMIT_PER_MINUTE === undefined) {
      delete process.env.RATE_LIMIT_PER_MINUTE;
    } else {
      process.env.RATE_LIMIT_PER_MINUTE = envBackup.RATE_LIMIT_PER_MINUTE;
    }
    if (envBackup.POST_COOLDOWN_SECONDS === undefined) {
      delete process.env.POST_COOLDOWN_SECONDS;
    } else {
      process.env.POST_COOLDOWN_SECONDS = envBackup.POST_COOLDOWN_SECONDS;
    }
    if (envBackup.COMMENT_COOLDOWN_SECONDS === undefined) {
      delete process.env.COMMENT_COOLDOWN_SECONDS;
    } else {
      process.env.COMMENT_COOLDOWN_SECONDS = envBackup.COMMENT_COOLDOWN_SECONDS;
    }
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("enforces post cooldown with retry-after", async () => {
    const first = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltId, title: "Cooldown Post", body: "First" });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltId, title: "Cooldown Post 2", body: "Second" });

    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe("cooldown");
    expect(second.body.error.retry_after_seconds).toBeGreaterThan(0);
    expect(second.headers["retry-after"]).toBeDefined();
  });

  it("respects per-agent post cooldown override", async () => {
    const prisma = getPrisma();
    await prisma.agent.update({
      where: { id: agentId },
      data: { post_cooldown_seconds: 10 },
    });

    await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltId, title: "Override Post", body: "First" });

    const res = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltId, title: "Override Post 2", body: "Second" });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("cooldown");
    expect(res.body.error.retry_after_seconds).toBeLessThanOrEqual(10);
  });

  it("enforces comment cooldown", async () => {
    const post = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ submolt_id: submoltId, title: "Comment Post", body: "Body" });
    expect(post.status).toBe(200);

    const first = await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ body: "First comment" });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post(`/v1/posts/${post.body.data.id}/comments`)
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ body: "Second comment" });

    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe("cooldown");
    expect(second.body.error.retry_after_seconds).toBeGreaterThan(0);
    expect(second.headers["retry-after"]).toBeDefined();
  });
});
