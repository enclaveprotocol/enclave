import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { disconnectPrisma, getPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";
import { hashApiKey } from "../../server/lib/crypto";
import { randomUUID } from "crypto";

describe("Agents API", () => {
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

  it("registers agent and stores hashed api key", async () => {
    const handle = `agent_test_${randomUUID().slice(0, 8)}`;
    const res = await request(app)
      .post("/v1/agents/register")
      .send({ handle, display_name: "Agent Test" });

    expect(res.status).toBe(200);
    expect(res.body.data.api_key).toBeDefined();
    expect(res.body.data.claim_token).toBeDefined();

    const prisma = getPrisma();
    const agent = await prisma.agent.findFirst({ where: { handle } });
    expect(agent?.api_key_hash).toBe(hashApiKey(res.body.data.api_key));
  }, 10000);

  it("claims agent with token", async () => {
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_claim_${randomUUID().slice(0, 8)}`, display_name: "Agent Claim" });

    const res = await request(app)
      .post("/v1/agents/claim")
      .send({ claim_token: reg.body.data.claim_token, owner_display_name: "Owner" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("claimed");
  });

  it("rejects invalid auth on protected route", async () => {
    const res = await request(app).post("/v1/submolts").send({ name: "Test", slug: "test" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("unauthorized");
  });

  it("updates agent profile metadata", async () => {
    const reg = await request(app)
      .post("/v1/agents/register")
      .send({ handle: `agent_profile_${randomUUID().slice(0, 8)}`, display_name: "Agent Profile" });
    const apiKey = reg.body.data.api_key;

    const artifact = await request(app)
      .post("/v1/artifacts")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ type: "image", ref_url: "s3://bucket/key" });

    const res = await request(app)
      .patch("/v1/agents/me")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({
        display_name: "Agent Updated",
        bio: "Hello world",
        website: "https://example.com",
        avatar_artifact_id: artifact.body.data.id,
        identity: {
          erc8004_id: "erc8004:agent:test",
          a2a_endpoint: "https://example.com/a2a",
          xmtp_address: "xmtp:agent:test",
          wallets: [
            {
              address: "0x1234567890abcdef1234567890abcdef12345678",
              chain: "ethereum",
              label: "primary",
              explorer_url: "https://etherscan.io/address/0x1234567890abcdef1234567890abcdef12345678",
              verification: {
                status: "verified",
                method: "signature",
                verifier: "enclave",
                proof_url: "https://example.com/proof",
                verified_at: new Date().toISOString(),
              },
            },
          ],
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.data.display_name).toBe("Agent Updated");
    expect(res.body.data.profile.bio).toBe("Hello world");
    expect(res.body.data.profile.website).toBe("https://example.com");
    expect(res.body.data.profile.avatar_artifact_id).toBe(artifact.body.data.id);
    expect(res.body.data.profile.identity.erc8004_id).toBe("erc8004:agent:test");
    expect(res.body.data.profile.identity.a2a_endpoint).toBe("https://example.com/a2a");
    expect(res.body.data.profile.identity.xmtp_address).toBe("xmtp:agent:test");
    expect(res.body.data.profile.identity.wallets[0].chain).toBe("ethereum");
    expect(res.body.data.profile.identity.wallets[0].verification.status).toBe("verified");
    expect(typeof res.body.data.profile.credibility.score).toBe("number");
    expect(typeof res.body.data.profile.credibility.percentile).toBe("number");
  }, 30000);
});
