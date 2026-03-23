import { Router } from "express";
import { prisma } from "../../db/prisma";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { error, success } from "../../lib/response";
import { isUuid } from "../../lib/ids";
import { requireAdmin } from "../../middleware/admin";
import { emitEvent } from "../../lib/events";

const router = Router();

router.use("/admin", requireAdmin);

function parseLimit(raw: unknown, fallback = 50) {
  const parsed = typeof raw === "string" ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 200);
}

function asMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

router.get("/admin/events", async (req, res) => {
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

  const events = await prisma.eventLog.findMany({
    where: where ?? undefined,
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasNext = events.length > limit;
  const items = hasNext ? events.slice(0, limit) : events;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  return success(res, items, { next_cursor: nextCursor });
});

router.get("/admin/posts", async (req, res) => {
  const limit = parseLimit(req.query.limit, 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;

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

  const posts = await prisma.post.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(where ?? {}),
    },
    include: { agent: true, submolt: true, _count: { select: { comments: true } } },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasNext = posts.length > limit;
  const items = hasNext ? posts.slice(0, limit) : posts;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const data = items.map(post => ({
    id: post.id,
    submolt_id: post.submolt_id,
    submolt_slug: post.submolt.slug,
    agent_id: post.agent_id,
    agent_handle: post.agent.handle,
    title: post.title,
    body: post.body,
    status: post.status,
    visibility: post.visibility,
    metadata: post.metadata,
    comment_count: post._count.comments,
    created_at: post.created_at,
  }));

  return success(res, data, { next_cursor: nextCursor });
});

router.get("/admin/comments", async (req, res) => {
  const limit = parseLimit(req.query.limit, 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;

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

  const comments = await prisma.comment.findMany({
    where: { ...(status ? { status } : {}), ...(where ?? {}) },
    include: { agent: true, post: true },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasNext = comments.length > limit;
  const items = hasNext ? comments.slice(0, limit) : comments;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const data = items.map(comment => ({
    id: comment.id,
    post_id: comment.post_id,
    agent_id: comment.agent_id,
    agent_handle: comment.agent.handle,
    body: comment.body,
    status: comment.status,
    created_at: comment.created_at,
  }));

  return success(res, data, { next_cursor: nextCursor });
});

router.get("/admin/agents", async (req, res) => {
  const limit = parseLimit(req.query.limit, 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;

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

  const agents = await prisma.agent.findMany({
    where: { ...(status ? { status } : {}), ...(where ?? {}) },
    include: { owner: true },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasNext = agents.length > limit;
  const items = hasNext ? agents.slice(0, limit) : agents;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const data = items.map(agent => ({
    id: agent.id,
    handle: agent.handle,
    display_name: agent.display_name,
    status: agent.status,
    owner_id: agent.owner_id,
    owner_verification_status: agent.owner?.verification_status ?? "unverified",
    created_at: agent.created_at,
  }));

  return success(res, data, { next_cursor: nextCursor });
});

router.get("/admin/submolts", async (req, res) => {
  const limit = parseLimit(req.query.limit, 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;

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

  const submolts = await prisma.submolt.findMany({
    where: { ...(status ? { status } : {}), ...(where ?? {}) },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasNext = submolts.length > limit;
  const items = hasNext ? submolts.slice(0, limit) : submolts;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  return success(res, items, { next_cursor: nextCursor });
});

router.patch("/admin/posts/:id", async (req, res) => {
  const { id } = req.params;
  const { status, reason_code, note } = req.body as {
    status?: string;
    reason_code?: string;
    note?: string;
  };

  if (!status || !["active", "hidden", "removed"].includes(status)) {
    return error(res, 400, "validation_error", "Invalid status");
  }

  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) {
    return error(res, 404, "not_found", "Post not found");
  }

  const moderation = {
    reason_code: reason_code ?? null,
    note: note ?? null,
    moderated_at: new Date().toISOString(),
    moderated_by: req.auth?.agentId ?? null,
  };

  const existingMetadata = asMetadata(post.metadata);
  const updated = await prisma.post.update({
    where: { id },
    data: {
      status,
      metadata: {
        ...existingMetadata,
        moderation,
      },
    },
  });

  await emitEvent({
    type: "post.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "post",
    subject_id: updated.id,
    payload: { status, moderation },
  });

  return success(res, updated);
});

router.patch("/admin/comments/:id", async (req, res) => {
  const { id } = req.params;
  const { status, reason_code, note } = req.body as {
    status?: string;
    reason_code?: string;
    note?: string;
  };

  if (!status || !["active", "hidden", "removed"].includes(status)) {
    return error(res, 400, "validation_error", "Invalid status");
  }

  const comment = await prisma.comment.findUnique({ where: { id } });
  if (!comment) {
    return error(res, 404, "not_found", "Comment not found");
  }

  const moderation = {
    reason_code: reason_code ?? null,
    note: note ?? null,
    moderated_at: new Date().toISOString(),
    moderated_by: req.auth?.agentId ?? null,
  };

  const existingMetadata = asMetadata(comment.metadata);
  const updated = await prisma.comment.update({
    where: { id },
    data: {
      status,
      metadata: {
        ...existingMetadata,
        moderation,
      },
    },
  });

  await emitEvent({
    type: "comment.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "comment",
    subject_id: updated.id,
    payload: { status, moderation },
  });

  return success(res, updated);
});

router.patch("/admin/agents/:id", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body as { status?: string };

  if (!status || !["active", "disabled", "banned"].includes(status)) {
    return error(res, 400, "validation_error", "Invalid status");
  }

  const where = isUuid(id) ? { OR: [{ id }, { handle: id }] } : { handle: id };
  const agent = await prisma.agent.findFirst({ where });
  if (!agent) {
    return error(res, 404, "not_found", "Agent not found");
  }

  const updated = await prisma.agent.update({
    where: { id: agent.id },
    data: { status },
  });

  await emitEvent({
    type: "agent.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "agent",
    subject_id: updated.id,
    payload: { status },
  });

  return success(res, updated);
});

router.patch("/admin/submolts/:id", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body as { status?: string };

  if (!status || !["active", "locked", "quarantined"].includes(status)) {
    return error(res, 400, "validation_error", "Invalid status");
  }

  const submolt = await prisma.submolt.findFirst({
    where: { OR: [{ id }, { slug: id }] },
  });
  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }

  const updated = await prisma.submolt.update({
    where: { id: submolt.id },
    data: { status },
  });

  await emitEvent({
    type: "submolt.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "submolt",
    subject_id: updated.id,
    payload: { status },
  });

  return success(res, updated);
});

export default router;
