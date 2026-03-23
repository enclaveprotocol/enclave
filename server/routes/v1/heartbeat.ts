import { Router, type Request, type Response } from "express";
import { prisma } from "../../db/prisma";
import { hashApiKey } from "../../lib/crypto";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { error, success } from "../../lib/response";

const router = Router();

function parseLimit(raw: unknown, fallback = 50) {
  const parsed = typeof raw === "string" ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 100);
}

async function resolveOptionalAgentId(req: Request, res: Response) {
  const header = req.header("Authorization");
  if (!header) return null;
  if (!header.startsWith("Bearer ")) {
    error(res, 401, "unauthorized", "Missing API key");
    return "error";
  }
  const apiKey = header.replace("Bearer ", "").trim();
  if (!apiKey) {
    error(res, 401, "unauthorized", "Missing API key");
    return "error";
  }
  const apiKeyHash = hashApiKey(apiKey);
  const agent = await prisma.agent.findFirst({ where: { api_key_hash: apiKeyHash } });
  if (!agent) {
    error(res, 401, "unauthorized", "Invalid API key");
    return "error";
  }
  if (agent.status !== "active") {
    error(res, 403, "forbidden", "Agent is not active");
    return "error";
  }
  return agent.id;
}

router.get("/heartbeat", async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const since = typeof req.query.since === "string" ? req.query.since : undefined;
  const rawCursor = cursor ?? since ?? null;
  const forParam = typeof req.query.for === "string" ? req.query.for : undefined;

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

  const agentId = await resolveOptionalAgentId(req, res);
  if (agentId === "error") return;
  if (forParam && forParam !== "me") {
    return error(res, 400, "validation_error", "Invalid for value", { field: "for" });
  }
  if (forParam === "me" && !agentId) {
    return error(res, 401, "unauthorized", "Missing API key");
  }

  const mutedIds = agentId
    ? (
        await prisma.mute.findMany({
          where: { muter_id: agentId },
          select: { muted_id: true },
        })
      ).map((entry) => entry.muted_id)
    : [];

  const andConditions = [];
  if (cursorWhere) {
    andConditions.push(cursorWhere);
  }
  if (forParam === "me" && agentId) {
    andConditions.push({ target_agent_id: agentId });
  } else {
    andConditions.push({ type: { not: "message.create" } });
  }
  if (mutedIds.length > 0) {
    andConditions.push({
      OR: [{ actor_agent_id: null }, { actor_agent_id: { notIn: mutedIds } }],
    });
  }

  const events = await prisma.eventLog.findMany({
    where: andConditions.length > 0 ? { AND: andConditions } : undefined,
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    take: limit + 1,
  });

  const hasNext = events.length > limit;
  const items = hasNext ? events.slice(0, limit) : events;
  const nextCursor =
    items.length > 0
      ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
      : rawCursor;

  const suggestedPollSeconds = Number(process.env.HEARTBEAT_POLL_SECONDS ?? 30);

  return success(res, {
    events: items,
    next_cursor: nextCursor,
    suggested_poll_seconds: suggestedPollSeconds,
    suggested_poll_ms: suggestedPollSeconds * 1000,
  });
});

export default router;
