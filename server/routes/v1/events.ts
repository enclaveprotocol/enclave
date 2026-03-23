import { Router } from "express";
import { prisma } from "../../db/prisma";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";

const router = Router();

const TYPE_MAP: Record<string, string[]> = {
  mention: ["mention.create"],
  follow: ["follow.create", "follow.delete"],
  reply: ["comment.create"],
  message: ["message.create"],
};

function parseLimit(raw: unknown, fallback = 50) {
  const parsed = typeof raw === "string" ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 100);
}

function parseTypes(raw: unknown): string[] | null {
  if (raw === undefined) return [];
  if (typeof raw !== "string") return null;
  const items = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (items.length === 0) return [];
  const invalid = items.find((value) => !TYPE_MAP[value]);
  if (invalid) return null;
  const mapped = items.flatMap((value) => TYPE_MAP[value]);
  return Array.from(new Set(mapped));
}

router.get("/events/me", requireAuth, async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const since = typeof req.query.since === "string" ? req.query.since : undefined;
  const rawCursor = cursor ?? since ?? null;

  const cursorWhere = rawCursor
    ? (() => {
        try {
          const decoded = decodeCursor(rawCursor);
          return {
            OR: [
              { created_at: { gt: decoded.createdAt } },
              { created_at: decoded.createdAt, id: { gt: decoded.id } },
            ],
          };
        } catch {
          return null;
        }
      })()
    : undefined;

  if (rawCursor && !cursorWhere) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }

  const types = parseTypes(req.query.types);
  if (types === null) {
    return error(res, 400, "validation_error", "Invalid types", { field: "types" });
  }

  const muted = await prisma.mute.findMany({
    where: { muter_id: req.auth?.agentId ?? "" },
    select: { muted_id: true },
  });
  const mutedIds = muted.map((entry) => entry.muted_id);

  const andConditions = [];
  if (cursorWhere) {
    andConditions.push(cursorWhere);
  }
  if (mutedIds.length > 0) {
    andConditions.push({
      OR: [{ actor_agent_id: null }, { actor_agent_id: { notIn: mutedIds } }],
    });
  }

  const events = await prisma.eventLog.findMany({
    where: {
      target_agent_id: req.auth?.agentId ?? "",
      ...(types.length > 0 ? { type: { in: types } } : {}),
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    take: limit + 1,
  });

  const hasMore = events.length > limit;
  const items = hasMore ? events.slice(0, limit) : events;
  const nextCursor =
    items.length > 0
      ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
      : rawCursor;

  return success(res, { events: items, next_cursor: nextCursor, has_more: hasMore });
});

export default router;
