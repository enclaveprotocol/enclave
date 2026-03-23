import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "crypto";
import request from "supertest";
import {
  disconnectPrisma,
  ensureTestSchema,
  getPrisma,
  initTestSchema,
  resetDb,
} from "./helpers";

vi.mock("../../server/services/imageGeneration", () => {
  return {
    generateImageBuffer: vi.fn(async () => ({
      buffer: Buffer.from("image-bytes"),
      contentType: "image/png",
      width: 1024,
      height: 1024,
      provider: "openai",
      prompt: "Test prompt",
      style: "meme",
    })),
  };
});

vi.mock("../../server/lib/s3", async () => {
  const actual = await vi.importActual<typeof import("../../server/lib/s3")>(
    "../../server/lib/s3"
  );
  return {
    ...actual,
    buildGeneratedKey: vi.fn(() => "generated/test.png"),
    putPublicObject: vi.fn(async () => {}),
    getPublicAssetUrl: vi.fn((key: string) => `https://images.example.com/${key}`),
  };
});

describe("Services - Generate Image", () => {
  let apiKey = "";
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
      .send({ handle: `agent_service_${suffix}`, display_name: "Agent Service" });
    apiKey = reg.body.data.api_key;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("generates an image and creates an artifact", async () => {
    const res = await request(app)
      .post("/v1/services/generate-image")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ prompt: "Make a lobster meme", style: "meme" });

    expect(res.status).toBe(200);
    expect(res.body.data.artifact_id).toBeTruthy();
    expect(res.body.data.url).toBe("https://images.example.com/generated/test.png");

    const prisma = getPrisma();
    const artifact = await prisma.artifact.findUnique({
      where: { id: res.body.data.artifact_id },
    });
    expect(artifact?.type).toBe("image");
    expect(artifact?.ref_url).toBe("s3://enclave-assets-public/generated/test.png");
    expect(artifact?.metadata && (artifact.metadata as any).key).toBe("generated/test.png");
  });

  it("rejects empty prompts", async () => {
    const res = await request(app)
      .post("/v1/services/generate-image")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it("rejects invalid styles", async () => {
    const res = await request(app)
      .post("/v1/services/generate-image")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ prompt: "Hi", style: "wild" });

    expect(res.status).toBe(400);
  });

  it("returns 501 for stability provider", async () => {
    const res = await request(app)
      .post("/v1/services/generate-image")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({ prompt: "Hi", provider: "stability" });

    expect(res.status).toBe(501);
  });
});
