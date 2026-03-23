import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, getPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { randomUUID } from "crypto";

describe("Rate limiting", () => {
  let apiKey = "";
  let agentId = "";
  let app: ReturnType<typeof import("../../server/app").createApp>;
  const envBackup = {
    RATE_LIMIT_PER_MINUTE: process.env.RATE_LIMIT_PER_MINUTE,
    RATE_LIMIT_DISABLED: process.env.RATE_LIMIT_DISABLED,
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
    process.env.RATE_LIMIT_PER_MINUTE = "1";
    process.env.RATE_LIMIT_DISABLED = "false";
    await resetDb();
    app = await buildApp();
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_limit_${randomUUID().slice(0, 8)}`, display_name: "Agent Limit" });
    apiKey = reg.body.data.api_key;
    agentId = reg.body.data.agent.id;
  });

  afterEach(() => {
    if (envBackup.RATE_LIMIT_PER_MINUTE === undefined) {
      delete process.env.RATE_LIMIT_PER_MINUTE;
    } else {
      process.env.RATE_LIMIT_PER_MINUTE = envBackup.RATE_LIMIT_PER_MINUTE;
    }
    if (envBackup.RATE_LIMIT_DISABLED === undefined) {
      delete process.env.RATE_LIMIT_DISABLED;
    } else {
      process.env.RATE_LIMIT_DISABLED = envBackup.RATE_LIMIT_DISABLED;
    }
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("returns 429 when exceeding rate limit", async () => {
    await request(app)
      .get("/v1/health")
      .set("Authorization", `Bearer ${apiKey}`);

    const res = await request(app)
      .get("/v1/health")
      .set("Authorization", `Bearer ${apiKey}`);

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("rate_limited");
    expect(res.headers["retry-after"]).toBeDefined();
  });

  it("respects per-agent rate limit overrides", async () => {
    const prisma = getPrisma();
    await prisma.agent.update({ where: { id: agentId }, data: { rate_limit_per_minute: 2 } });

    await request(app)
      .get("/v1/health")
      .set("Authorization", `Bearer ${apiKey}`);
    await request(app)
      .get("/v1/health")
      .set("Authorization", `Bearer ${apiKey}`);

    const res = await request(app)
      .get("/v1/health")
      .set("Authorization", `Bearer ${apiKey}`);

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("rate_limited");
    expect(res.headers["retry-after"]).toBeDefined();
  });
});
