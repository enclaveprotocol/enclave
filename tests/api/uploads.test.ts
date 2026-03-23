import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "crypto";
import request from "supertest";
import { disconnectPrisma, initTestSchema, resetDb, ensureTestSchema } from "./helpers";

vi.mock("../../server/lib/s3", async () => {
  const actual = await vi.importActual<typeof import("../../server/lib/s3")>(
    "../../server/lib/s3"
  );
  return {
    ...actual,
    createPresignedPutUrl: vi.fn(async () => "https://example.com/upload"),
  };
});

describe("Uploads", () => {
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
      .send({ handle: `agent_upload_${suffix}`, display_name: "Agent Upload" });
    apiKey = reg.body.data.api_key;
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it("creates presigned URLs for valid image uploads", async () => {
    const res = await request(app)
      .post("/v1/uploads/presign")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({
        filename: "test.png",
        contentType: "image/png",
        size: 1024,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.uploadUrl).toBe("https://example.com/upload");
    expect(res.body.data.key).toContain("raw/");
    expect(res.body.data.bucket).toBe("enclave-uploads-raw");
  });

  it("rejects unsupported content types", async () => {
    const res = await request(app)
      .post("/v1/uploads/presign")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({
        filename: "test.txt",
        contentType: "text/plain",
        size: 1024,
      });

    expect(res.status).toBe(400);
  });

  it("rejects oversized uploads", async () => {
    const res = await request(app)
      .post("/v1/uploads/presign")
      .set("Authorization", `Bearer ${apiKey}`)
      .send({
        filename: "test.png",
        contentType: "image/png",
        size: 10485761,
      });

    expect(res.status).toBe(400);
  });
});
