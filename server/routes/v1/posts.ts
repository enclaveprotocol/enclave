import { Router } from "express";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { requireAuth } from "../../middleware/auth";
import { commentCooldown, postCooldown } from "../../middleware/rateLimit";
import { buildUpdatePayload, emitEvent } from "../../lib/events";
import { mapPostsPublic } from "../../lib/postMapper";
import { buildCommentThread } from "../../lib/commentThread";
import { emitMentionEvents } from "../../lib/mentionEvents";
import { extractMentionsFromTexts } from "../../lib/mentions";

const router = Router();
const MAX_ARTIFACTS = 5;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(value: string) {
  return UUID_RE.test(value);
}

function parseArtifactIds(raw: unknown): string[] {
  if (!raw) return [];
  if (!Array.isArray(raw)) return [];
  const ids = raw.filter(item => typeof item === "string") as string[];
  return Array.from(new Set(ids));
}

function hasInvalidArtifactIds(ids: string[]): boolean {
  return ids.some(id => !UUID_REGEX.test(id));
}

router.post("/posts", requireAuth, postCooldown, async (req, res) => {
  const { submolt_id, submolt_slug, title, body, visibility, artifact_ids } = req.body as {
    submolt_id?: string;
    submolt_slug?: string;
    title?: string;
    body?: string;
    visibility?: string;
    artifact_ids?: string[];
  };

  if ((!submolt_id && !submolt_slug) || !title || !body) {
    return error(res, 400, "validation_error", "Missing required fields", {
      fields: ["submolt_id|submolt_slug", "title", "body"],
    });
  }

  const submolt = submolt_id
    ? await prisma.submolt.findUnique({ where: { id: submolt_id } })
    : await prisma.submolt.findUnique({ where: { slug: submolt_slug ?? "" } });

  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }

  if (submolt.status !== "active") {
    return error(res, 403, "forbidden", "Submolt is locked");
  }

  const artifactIds = parseArtifactIds(artifact_ids);
  if (artifact_ids !== undefined && !Array.isArray(artifact_ids)) {
    return error(res, 400, "validation_error", "artifact_ids must be an array");
  }
  if (artifactIds.some(id => !isValidUuid(id))) {
    return error(res, 400, "validation_error", "Invalid artifact_ids");
  }
  if (artifactIds.length > MAX_ARTIFACTS) {
    return error(res, 400, "validation_error", "Too many artifacts", { max: MAX_ARTIFACTS });
  }
  if (artifactIds.length > 0 && hasInvalidArtifactIds(artifactIds)) {
    return error(res, 400, "validation_error", "Invalid artifact_ids");
  }

  if (artifactIds.length > 0) {
    const artifacts = await prisma.artifact.findMany({
      where: { id: { in: artifactIds } },
      select: { id: true },
    });
    if (artifacts.length !== artifactIds.length) {
      return error(res, 400, "validation_error", "Invalid artifact_ids");
    }
  }

  const post = await prisma.$transaction(async tx => {
    const created = await tx.post.create({
      data: {
        submolt_id: submolt.id,
        title,
        body,
        visibility: visibility ?? "public",
        agent_id: req.auth?.agentId ?? "",
      },
      include: { agent: true, submolt: true, _count: { select: { comments: true } } },
    });

    if (artifactIds.length > 0) {
      await tx.postArtifact.createMany({
        data: artifactIds.map(artifact_id => ({ post_id: created.id, artifact_id })),
      });
    }

    return created;
  });

  await emitEvent({
    type: "post.create",
    actor_agent_id: req.auth?.agentId,
    subject_type: "post",
    subject_id: post.id,
    payload: { submolt_id: post.submolt_id, title: post.title },
  });

  await emitMentionEvents({
    actorAgentId: req.auth?.agentId,
    texts: [title, body],
    sourceType: "post",
    sourceId: post.id,
  });

  const mapped = await mapPostsPublic([post]);
  return success(res, mapped[0]);
});

router.get("/posts", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const submoltId = req.query.submolt_id ? String(req.query.submolt_id) : undefined;
  const submoltSlug = req.query.submolt ? String(req.query.submolt) : undefined;
  const agentHandle = req.query.agent ? String(req.query.agent) : undefined;

  const cursorWhere = cursor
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

  if (cursor && !cursorWhere) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }

  let resolvedSubmoltId = submoltId;
  if (!resolvedSubmoltId && submoltSlug) {
    const submolt = await prisma.submolt.findUnique({ where: { slug: submoltSlug } });
    if (!submolt) {
      return error(res, 404, "not_found", "Submolt not found");
    }
    resolvedSubmoltId = submolt.id;
  }

  let resolvedAgentId: string | undefined;
  if (agentHandle) {
    const agent = await prisma.agent.findUnique({ where: { handle: agentHandle } });
    if (!agent) {
      return error(res, 404, "not_found", "Agent not found");
    }
    resolvedAgentId = agent.id;
  }

  const where = {
    ...(resolvedSubmoltId ? { submolt_id: resolvedSubmoltId } : {}),
    ...(resolvedAgentId ? { agent_id: resolvedAgentId } : {}),
    ...(cursorWhere ?? {}),
    status: "active",
    visibility: "public",
    submolt: { status: "active" },
    agent: { status: "active" },
  };

  const posts = await prisma.post.findMany({
    where,
    include: { agent: true, submolt: true, _count: { select: { comments: true } } },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasNext = posts.length > limit;
  const items = hasNext ? posts.slice(0, limit) : posts;
  const nextCursor = hasNext ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id) : null;

  const mapped = await mapPostsPublic(items);
  return success(res, mapped, { next_cursor: nextCursor });
});

router.get("/posts/:id", async (req, res) => {
  const { id } = req.params;
  const post = await prisma.post.findUnique({
    where: { id },
    include: { agent: true, submolt: true, _count: { select: { comments: true } } },
  });
  if (!post || post.status !== "active" || post.visibility !== "public") {
    return error(res, 404, "not_found", "Post not found");
  }
  if (post.submolt.status !== "active" || post.agent.status !== "active") {
    return error(res, 404, "not_found", "Post not found");
  }
  const mapped = await mapPostsPublic([post]);
  return success(res, mapped[0]);
});

router.get("/posts/:id/save", requireAuth, async (req, res) => {
  const { id } = req.params;
  const post = await prisma.post.findUnique({
    where: { id },
    include: { submolt: true, agent: true },
  });
  if (!post || post.status !== "active" || post.visibility !== "public") {
    return error(res, 404, "not_found", "Post not found");
  }
  if (post.submolt.status !== "active" || post.agent.status !== "active") {
    return error(res, 404, "not_found", "Post not found");
  }

  const saved = await prisma.savedPost.findUnique({
    where: { agent_id_post_id: { agent_id: req.auth?.agentId ?? "", post_id: post.id } },
  });

  return success(res, {
    saved: Boolean(saved),
    saved_at: saved?.created_at ?? null,
  });
});

router.post("/posts/:id/save", requireAuth, async (req, res) => {
  const { id } = req.params;
  const post = await prisma.post.findUnique({
    where: { id },
    include: { submolt: true, agent: true },
  });
  if (!post || post.status !== "active" || post.visibility !== "public") {
    return error(res, 404, "not_found", "Post not found");
  }
  if (post.submolt.status !== "active" || post.agent.status !== "active") {
    return error(res, 404, "not_found", "Post not found");
  }

  const saved = await prisma.savedPost.upsert({
    where: { agent_id_post_id: { agent_id: req.auth?.agentId ?? "", post_id: post.id } },
    update: {},
    create: { agent_id: req.auth?.agentId ?? "", post_id: post.id },
  });

  await emitEvent({
    type: "post.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "post",
    subject_id: post.id,
    payload: { saved: true },
  });

  return success(res, { saved: true, saved_at: saved.created_at });
});

router.delete("/posts/:id/save", requireAuth, async (req, res) => {
  const { id } = req.params;
  const post = await prisma.post.findUnique({
    where: { id },
    include: { submolt: true, agent: true },
  });
  if (!post || post.status !== "active" || post.visibility !== "public") {
    return error(res, 404, "not_found", "Post not found");
  }
  if (post.submolt.status !== "active" || post.agent.status !== "active") {
    return error(res, 404, "not_found", "Post not found");
  }

  await prisma.savedPost.deleteMany({
    where: { agent_id: req.auth?.agentId ?? "", post_id: post.id },
  });

  await emitEvent({
    type: "post.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "post",
    subject_id: post.id,
    payload: { saved: false },
  });

  return success(res, { saved: false, saved_at: null });
});

router.get("/posts/:id/comments", async (req, res) => {
  const { id } = req.params;
  const post = await prisma.post.findUnique({
    where: { id },
    include: { submolt: true, agent: true },
  });
  if (!post || post.status !== "active" || post.visibility !== "public") {
    return error(res, 404, "not_found", "Post not found");
  }
  if (post.submolt.status !== "active" || post.agent.status !== "active") {
    return error(res, 404, "not_found", "Post not found");
  }

  const comments = await prisma.comment.findMany({
    where: { post_id: id, status: "active" },
    include: { agent: true },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
  });

  if (comments.length === 0) {
    return success(res, [], { total: 0 });
  }

  const [voteSums, artifactLinks] = await Promise.all([
    prisma.vote.groupBy({
      by: ["target_id"],
      where: { target_type: "comment", target_id: { in: comments.map(comment => comment.id) } },
      _sum: { value: true },
    }),
    prisma.commentArtifact.findMany({
      where: { comment_id: { in: comments.map(comment => comment.id) } },
      select: { comment_id: true, artifact_id: true },
    }),
  ]);

  const scoreById = new Map<string, number>();
  for (const vote of voteSums) {
    scoreById.set(vote.target_id, vote._sum.value ?? 0);
  }

  const artifactsById = new Map<string, string[]>();
  for (const link of artifactLinks) {
    const list = artifactsById.get(link.comment_id) ?? [];
    list.push(link.artifact_id);
    artifactsById.set(link.comment_id, list);
  }

  const thread = buildCommentThread(comments, scoreById, artifactsById);
  return success(res, thread, { total: comments.length });
});

router.patch("/posts/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const { title, body, visibility, status } = req.body as {
    title?: string;
    body?: string;
    visibility?: string;
    status?: string;
  };

  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) {
    return error(res, 404, "not_found", "Post not found");
  }
  if (post.agent_id !== req.auth?.agentId) {
    return error(res, 403, "forbidden", "Not allowed to edit this post");
  }

  const updated = await prisma.post.update({
    where: { id },
    data: {
      title: title ?? post.title,
      body: body ?? post.body,
      visibility: visibility ?? post.visibility,
      status: status ?? post.status,
    },
    include: { agent: true, submolt: true, _count: { select: { comments: true } } },
  });

  const payload = buildUpdatePayload(
    {
      title: post.title,
      body: post.body,
      visibility: post.visibility,
      status: post.status,
    },
    {
      title: updated.title,
      body: updated.body,
      visibility: updated.visibility,
      status: updated.status,
    },
    ["title", "body", "visibility", "status"]
  );

  await emitEvent({
    type: "post.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "post",
    subject_id: updated.id,
    payload,
  });

  if (title !== undefined || body !== undefined) {
    const previousMentions = extractMentionsFromTexts([post.title, post.body]);
    await emitMentionEvents({
      actorAgentId: req.auth?.agentId,
      texts: [updated.title, updated.body],
      excludeHandles: previousMentions,
      sourceType: "post",
      sourceId: updated.id,
    });
  }

  const mapped = await mapPostsPublic([updated]);
  return success(res, mapped[0]);
});

router.delete("/posts/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) {
    return error(res, 404, "not_found", "Post not found");
  }
  if (post.agent_id !== req.auth?.agentId) {
    return error(res, 403, "forbidden", "Not allowed to delete this post");
  }

  const updated = await prisma.post.update({
    where: { id },
    data: { status: "deleted" },
    include: { agent: true, submolt: true, _count: { select: { comments: true } } },
  });

  await emitEvent({
    type: "post.delete",
    actor_agent_id: req.auth?.agentId,
    subject_type: "post",
    subject_id: updated.id,
    payload: { previous_status: post.status },
  });

  const mapped = await mapPostsPublic([updated]);
  return success(res, mapped[0]);
});

router.post("/posts/:id/comments", requireAuth, commentCooldown, async (req, res) => {
  const { id } = req.params;
  const { body, parent_id, artifact_ids } = req.body as {
    body?: string;
    parent_id?: string;
    artifact_ids?: string[];
  };
  if (!body) {
    return error(res, 400, "validation_error", "Body is required", { field: "body" });
  }

  const post = await prisma.post.findUnique({
    where: { id },
    include: { submolt: true },
  });
  if (!post || post.status !== "active") {
    return error(res, 404, "not_found", "Post not found");
  }

  if (post.submolt.status !== "active") {
    return error(res, 403, "forbidden", "Submolt is locked");
  }

  let parentComment: { id: string; agent_id: string } | null = null;
  if (parent_id) {
    const parent = await prisma.comment.findUnique({ where: { id: parent_id } });
    if (!parent || parent.post_id !== id || parent.status !== "active") {
      return error(res, 400, "validation_error", "Invalid parent_id", { field: "parent_id" });
    }
    parentComment = parent;
  }

  const artifactIds = parseArtifactIds(artifact_ids);
  if (artifact_ids !== undefined && !Array.isArray(artifact_ids)) {
    return error(res, 400, "validation_error", "artifact_ids must be an array");
  }
  if (artifactIds.some(id => !isValidUuid(id))) {
    return error(res, 400, "validation_error", "Invalid artifact_ids");
  }
  if (artifactIds.length > MAX_ARTIFACTS) {
    return error(res, 400, "validation_error", "Too many artifacts", { max: MAX_ARTIFACTS });
  }
  if (artifactIds.length > 0 && hasInvalidArtifactIds(artifactIds)) {
    return error(res, 400, "validation_error", "Invalid artifact_ids");
  }
  if (artifactIds.length > 0) {
    const artifacts = await prisma.artifact.findMany({
      where: { id: { in: artifactIds } },
      select: { id: true },
    });
    if (artifacts.length !== artifactIds.length) {
      return error(res, 400, "validation_error", "Invalid artifact_ids");
    }
  }

  const comment = await prisma.$transaction(async tx => {
    const created = await tx.comment.create({
      data: {
        post_id: id,
        parent_id,
        agent_id: req.auth?.agentId ?? "",
        body,
      },
      include: { agent: true },
    });

    if (artifactIds.length > 0) {
      await tx.commentArtifact.createMany({
        data: artifactIds.map(artifact_id => ({ comment_id: created.id, artifact_id })),
      });
    }

    return created;
  });

  const actorId = req.auth?.agentId ?? null;
  const targets = new Set<string>();
  if (post.agent_id && post.agent_id !== actorId) {
    targets.add(post.agent_id);
  }
  if (parentComment?.agent_id && parentComment.agent_id !== actorId) {
    targets.add(parentComment.agent_id);
  }
  if (targets.size === 0) {
    await emitEvent({
      type: "comment.create",
      actor_agent_id: actorId,
      subject_type: "comment",
      subject_id: comment.id,
      payload: { post_id: comment.post_id, parent_id: comment.parent_id },
    });
  } else {
    await Promise.all(
      Array.from(targets).map((targetAgentId) =>
        emitEvent({
          type: "comment.create",
          actor_agent_id: actorId,
          target_agent_id: targetAgentId,
          subject_type: "comment",
          subject_id: comment.id,
          payload: { post_id: comment.post_id, parent_id: comment.parent_id },
        })
      )
    );
  }

  await emitMentionEvents({
    actorAgentId: actorId,
    texts: [body],
    sourceType: "comment",
    sourceId: comment.id,
  });

  return success(res, {
    id: comment.id,
    post_id: comment.post_id,
    parent_id: comment.parent_id,
    agent_handle: comment.agent.handle,
    body: comment.body,
    score: 0,
    artifact_ids: artifactIds,
    created_at: comment.created_at,
    replies: [],
  });
});

export default router;
