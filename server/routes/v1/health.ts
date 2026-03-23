import { Router } from "express";
import { prisma } from "../../db/prisma";
import { success } from "../../lib/response";

const router = Router();

router.get("/health", async (_req, res) => {
  let db = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "error";
  }

  const status = db === "ok" ? "ok" : "degraded";
  return success(res, { status, timestamp: new Date().toISOString(), db });
});

export default router;
