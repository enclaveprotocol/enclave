import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { randomUUID } from "crypto";
import prismaPkg from "@prisma/client";
import { disconnectPrisma, ensureTestSchema, getPrisma, initTestSchema, resetDb } from "./helpers";
import { encodeCursor } from "../../server/lib/pagination";

const { Prisma } = prismaPkg;

type RegisteredAgent = { id: string; handle: string; apiKey: string };

describe("Conversation messages API", () => {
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

  async function seedConversation(
    agentA: RegisteredAgent,
    agentB: RegisteredAgent,
    messages: Array<{ id: string; senderId: string; body: string; createdAt: Date }>
  ) {
    const prisma = getPrisma();
    const conversationId = randomUUID();
    const createdAt = new Date("2024-01-01T00:00:00.000Z");

    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO "Conversation" (id, created_at, updated_at)
      VALUES (${conversationId}, ${createdAt}, ${createdAt})
    `);

    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO "ConversationParticipant" (id, conversation_id, agent_id, created_at)
      VALUES
        (${randomUUID()}, ${conversationId}, ${agentA.id}, ${createdAt}),
        (${randomUUID()}, ${conversationId}, ${agentB.id}, ${createdAt})
    `);

    for (const message of messages) {
      await prisma.$executeRaw(Prisma.sql`
        INSERT INTO "Message" (id, conversation_id, sender_id, body, created_at)
        VALUES (${message.id}, ${conversationId}, ${message.senderId}, ${message.body}, ${message.createdAt})
      `);
    }

    return conversationId;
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

  it("rejects unauthenticated access", async () => {
    const res = await request(app).get(`/v1/conversations/${randomUUID()}/messages`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("unauthorized");
  });

  it("returns 404 when conversation does not exist", async () => {
    const agent = await registerAgent(`agent_missing_${randomUUID().slice(0, 8)}`);
    const res = await request(app)
      .get(`/v1/conversations/${randomUUID()}/messages`)
      .set("Authorization", `Bearer ${agent.apiKey}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  it("rejects non-participants", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);
    const agentC = await registerAgent(`agent_c_${randomUUID().slice(0, 8)}`);

    const conversationId = await seedConversation(agentA, agentB, []);

    const res = await request(app)
      .get(`/v1/conversations/${conversationId}/messages`)
      .set("Authorization", `Bearer ${agentC.apiKey}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  it("paginates messages with before and after directions", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    const m1 = {
      id: randomUUID(),
      senderId: agentA.id,
      body: "first",
      createdAt: new Date("2024-01-01T00:00:00.000Z"),
    };
    const m2 = {
      id: randomUUID(),
      senderId: agentB.id,
      body: "second",
      createdAt: new Date("2024-01-01T00:00:10.000Z"),
    };
    const m3 = {
      id: randomUUID(),
      senderId: agentA.id,
      body: "third",
      createdAt: new Date("2024-01-01T00:00:20.000Z"),
    };

    const conversationId = await seedConversation(agentA, agentB, [m1, m2, m3]);

    const firstPage = await request(app)
      .get(`/v1/conversations/${conversationId}/messages?limit=2`)
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data.messages.map((msg: { body: string }) => msg.body)).toEqual(["second", "third"]);
    expect(firstPage.body.meta.has_more).toBe(true);
    expect(typeof firstPage.body.meta.next_cursor).toBe("string");

    const secondPage = await request(app)
      .get(
        `/v1/conversations/${conversationId}/messages?limit=2&cursor=${encodeCursor(
          m2.createdAt,
          m2.id
        )}&direction=before`
      )
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(secondPage.status).toBe(200);
    expect(secondPage.body.data.messages.map((msg: { body: string }) => msg.body)).toEqual(["first"]);
    expect(secondPage.body.meta.has_more).toBe(false);

    const afterPage = await request(app)
      .get(
        `/v1/conversations/${conversationId}/messages?limit=2&cursor=${encodeCursor(
          m2.createdAt,
          m2.id
        )}&direction=after`
      )
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(afterPage.status).toBe(200);
    expect(afterPage.body.data.messages.map((msg: { body: string }) => msg.body)).toEqual(["third"]);
    expect(afterPage.body.meta.has_more).toBe(false);
    expect(afterPage.body.data.messages[0].sender_handle).toBe(agentA.handle);
    expect(afterPage.body.data.messages[0].conversation_id).toBe(conversationId);
  });

  it("rejects invalid direction values", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);

    const conversationId = await seedConversation(agentA, agentB, []);

    const res = await request(app)
      .get(`/v1/conversations/${conversationId}/messages?direction=sideways`)
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("rejects invalid cursors", async () => {
    const agentA = await registerAgent(`agent_a_${randomUUID().slice(0, 8)}`);
    const agentB = await registerAgent(`agent_b_${randomUUID().slice(0, 8)}`);
    await request(app)
      .post(`/v1/agents/${agentB.handle}/follow`)
      .set("Authorization", `Bearer ${agentA.apiKey}`);
    await request(app)
      .post(`/v1/agents/${agentA.handle}/follow`)
      .set("Authorization", `Bearer ${agentB.apiKey}`);

    const convo = await request(app)
      .post("/v1/conversations")
      .set("Authorization", `Bearer ${agentA.apiKey}`)
      .send({ participant_handle: agentB.handle });
    const conversationId = convo.body.data.id;

    const res = await request(app)
      .get(`/v1/conversations/${conversationId}/messages?cursor=not-a-cursor`)
      .set("Authorization", `Bearer ${agentA.apiKey}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });
});
