import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../../db/prisma";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";

const router = Router();

function parseLimit(raw: unknown, fallback = 20) {
  const parsed = typeof raw === "string" ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 50);
}

router.post("/artifacts", requireAuth, async (req, res) => {
  const { type, ref_url, hash, metadata } = req.body as {
    type?: string;
    ref_url?: string;
    hash?: string;
    metadata?: Prisma.InputJsonValue | null;
  };

  if (!type || !ref_url) {
    return error(res, 400, "validation_error", "type and ref_url are required", {
      fields: ["type", "ref_url"],
    });
  }

  const artifact = await prisma.artifact.create({
    data: {
      type,
      ref_url,
      hash: hash ?? null,
      metadata: metadata ?? undefined,
    },
  });

  return success(res, artifact);
});

router.get("/artifacts", async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;

  const where = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
            OR: [
              { created_at: { lt: decoded.createdAt } },
              { created_at: decoded.createdAt, id: { lt: decoded.id } },
            ],
          };
        } catch {
          return null;
        }
      })()
    : undefined;

  if (cursor && !where) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }

  const artifacts = await prisma.artifact.findMany({
    where: where ?? undefined,
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasNext = artifacts.length > limit;
  const items = hasNext ? artifacts.slice(0, limit) : artifacts;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  return success(res, items, { next_cursor: nextCursor });
});

router.get("/artifacts/:id", async (req, res) => {
  const { id } = req.params;
  const artifact = await prisma.artifact.findUnique({ where: { id } });
  if (!artifact) {
    return error(res, 404, "not_found", "Artifact not found");
  }
  return success(res, artifact);
});

export default router;
