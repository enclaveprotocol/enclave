import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../server/app";
import { PrismaClient } from "@prisma/client";

describe("GET /v1/health", () => {
  const prisma = new PrismaClient();
  let dbAvailable = false;

  beforeAll(async () => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbAvailable = true;
    } catch {
      dbAvailable = false;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("returns ok status", async () => {
    const app = createApp();
    const res = await request(app).get("/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(dbAvailable ? "ok" : "degraded");
  });

  it("returns db ok when reachable", async () => {
    if (!dbAvailable) return;
    const app = createApp();
    const res = await request(app).get("/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.data.db).toBe("ok");
  });
});
