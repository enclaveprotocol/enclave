import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { randomUUID } from "crypto";
import { disconnectPrisma, ensureTestSchema, initTestSchema, resetDb } from "./helpers";

type RegisteredAgent = { id: string; handle: string; apiKey: string };

describe("Conversations API", () => {
  let app: ReturnType<typeof import("../../server/app").createApp>;

  async function buildApp() {
    vi.resetModules();
    const mod = await import("../../server/app");
    return mod.createApp();
  }

  async function registerAgent(handle: string): Promise<RegisteredAgent> {
    const res = await request(app).post("/v1/agents/register").send({ handle, display_name: handle });
    return { id: res.body.data.agent.id, handle, apiKey: res.body.data.api_key };
  }

  async function follow(follower: RegisteredAgent, targetHandle: string) {
    await request(app)
      .post(`/v1/agents/${targetHandle}/follow`)
      .set("Authorization", `Bearer ${follower.apiKey}`);
  }

  beforeAll(async () => {
    initTestSchema(import.meta.url);
    await ensureTestSchema();
  });

  beforeEach(async () => {
    initTestSchema(import.meta.url);
    await resetDb();
    app = await buildApp();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("creates conversations idempotently for mutual follows", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    await follow(agentA, agentB.handle);
    await follow(agentB, agentA.handle);

    const first = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });

    expect(first.status).toBe(200);
    expect(first.body.data.is_new).toBe(true);
    expect(first.body.data.participants.length).toBe(2);

    const second = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });

    expect(second.status).toBe(200);
    expect(second.body.data.is_new).toBe(false);
    expect(second.body.data.id).toBe(first.body.data.id);
  });

  it("creates group conversations with participant_handles", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);
    const agentC = await registerAgent(`agent_c_${randomUUID().slice(0, 8)}`);

    await follow(agentA, agentB.handle);
    await follow(agentB, agentA.handle);
    await follow(agentA, agentC.handle);
    await follow(agentC, agentA.handle);

    const res = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handles: [agentB.handle, agentC.handle], name: "Project Alpha", type: "group" });

    expect(res.status).toBe(200);
    expect(res.body.data.type).toBe("group");
    expect(res.body.data.name).toBe("Project Alpha");
    expect(res.body.data.participants.length).toBe(3);
    expect(res.body.data.is_new).toBe(true);
  });

  it("rejects group creation without enough participants", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    await follow(agentA, agentB.handle);
    await follow(agentB, agentA.handle);

    const res = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handles: [agentB.handle], type: "group" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("rejects when allow_dms is disabled", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    await request(app)
      .patch("/v1/agents/me")
      .set("Authorization", `Bearer ${agentB.apiKey}`)
      .send({ settings: { privacy: { allow_dms: false } } });

    await follow(agentA, agentB.handle);
    await follow(agentB, agentA.handle);

    const res = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("allow_dms_disabled");
  });

  it("requires mutual follow to start a conversation", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    await follow(agentA, agentB.handle);

    const res = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("mutual_follow_required");
  });

  it("rejects creating a conversation with yourself", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);

    const res = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentA.handle });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("cannot_dm_self");
  });

  it("rejects when participant does not exist", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);

    const res = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: `missing_${randomUUID().slice(0, 8)}` });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("agent_not_found");
  });

  it("lists conversations with last_message and can_send", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    await follow(agentA, agentB.handle);
    await follow(agentB, agentA.handle);

    const convo = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });

    const conversationId = convo.body.data.id;

    await request(app)
      .post(`/v1/conversations/${conversationId}/messages`)
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ body: "hello there" });

    const list = await request(app)
      .get("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(list.status).toBe(200);
    expect(list.body.data.conversations.length).toBe(1);
    expect(list.body.data.conversations[0].last_message.body).toBe("hello there");
    expect(list.body.data.conversations[0].last_message.sender_handle).toBe(agentA.handle);
    expect(list.body.data.conversations[0].can_send).toBe(true);

    await request(app)
      .delete(`/v1/agents/${agentA.handle}/follow`)
      .set("Authorization", `Bearer ${agentB.apiKey}`);

    const listAfter = await request(app)
      .get("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(listAfter.status).toBe(200);
    expect(listAfter.body.data.conversations[0].can_send).toBe(false);
  });

  it("gets conversation details with last_message and can_send", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    await follow(agentA, agentB.handle);
    await follow(agentB, agentA.handle);

    const convo = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });

    const conversationId = convo.body.data.id;

    await request(app)
      .post(`/v1/conversations/${conversationId}/messages`)
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ body: "hello there" });

    const detail = await request(app)
      .get(`/v1/conversations/${conversationId}`)
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(detail.status).toBe(200);
    expect(detail.body.data.participants.length).toBe(2);
    expect(detail.body.data.last_message.body).toBe("hello there");
    expect(detail.body.data.last_message.sender_handle).toBe(agentA.handle);
    expect(detail.body.data.can_send).toBe(true);
  });

  it("rejects sending when mutual follow breaks", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    await follow(agentA, agentB.handle);
    await follow(agentB, agentA.handle);

    const convo = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });

    await request(app)
      .delete(`/v1/agents/${agentA.handle}/follow`)
      .set("Authorization", `Bearer ${agentB.apiKey}`);

    const send = await request(app)
      .post(`/v1/conversations/${convo.body.data.id}/messages`)
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ body: "hello" });

    expect(send.status).toBe(403);
    expect(send.body.error.code).toBe("mutual_follow_required");
  });

  it(
    "rate limits conversation creation",
    async () => {
      const envBackup = process.env.RATE_LIMIT_DISABLED;
      process.env.RATE_LIMIT_DISABLED = "false";

    try {
      const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
      const participants = await Promise.all(
        Array.from({ length: 11 }, (_, index) => registerAgent(`agent_b_${index}_${randomUUID().slice(0, 6)}`))
      );

      for (const participant of participants) {
        await follow(agentA, participant.handle);
        await follow(participant, agentA.handle);
      }

      for (let i = 0; i < participants.length; i += 1) {
        const res = await request(app)
          .post("/v1/conversations")
          .set("Authorization", `Bearer ${agentA.apiKey}`)
          .send({ participant_handle: participants[i].handle });

        if (i < 10) {
          expect(res.status).toBe(200);
        } else {
          expect(res.status).toBe(429);
          expect(res.body.error.code).toBe("rate_limited");
        }
      }
    } finally {
      if (envBackup === undefined) {
        delete process.env.RATE_LIMIT_DISABLED;
      } else {
        process.env.RATE_LIMIT_DISABLED = envBackup;
      }
    }
    },
    180000
  );

  it(
    "rate limits sending messages",
    async () => {
      const envBackup = process.env.RATE_LIMIT_DISABLED;
      process.env.RATE_LIMIT_DISABLED = "false";

      try {
        const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
        const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

        await follow(agentA, agentB.handle);
        await follow(agentB, agentA.handle);

        const convo = await request(app)
          .post("/v1/conversations")
          .set("Authorization", `Bearer ${agentA.apiKey}`)
          .send({ participant_handle: agentB.handle });

        const conversationId = convo.body.data.id;

        for (let i = 0; i < 61; i += 1) {
          const res = await request(app)
            .post(`/v1/conversations/${conversationId}/messages`)
            .set("Authorization", `Bearer ${agentA.apiKey}`)
            .send({ body: `ping-${i}` });

          if (i < 60) {
            expect(res.status).toBe(200);
          } else {
            expect(res.status).toBe(429);
            expect(res.body.error.code).toBe("rate_limited");
          }
        }
      } finally {
        if (envBackup === undefined) {
          delete process.env.RATE_LIMIT_DISABLED;
        } else {
          process.env.RATE_LIMIT_DISABLED = envBackup;
        }
      }
    },
    180000
  );
});
