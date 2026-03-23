import { Router } from "express";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";
import { commentCooldown } from "../../middleware/rateLimit";
import { emitEvent } from "../../lib/events";
import { emitMentionEvents } from "../../lib/mentionEvents";

const router = Router();
const MAX_ARTIFACTS = 5;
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

router.post("/comments", requireAuth, commentCooldown, async (req, res) => {
  const { post_id, parent_id, body, artifact_ids } = req.body as {
    post_id?: string;
    parent_id?: string | null;
    body?: string;
    artifact_ids?: string[];
  };

  if (!post_id || !body) {
    return error(res, 400, "validation_error", "post_id and body are required", {
      fields: ["post_id", "body"],
    });
  }

  const post = await prisma.post.findUnique({
    where: { id: post_id },
    include: { submolt: true, agent: true },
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
    if (!parent || parent.post_id !== post_id || parent.status !== "active") {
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
        post_id,
        parent_id: parent_id ?? null,
        body,
        agent_id: req.auth?.agentId ?? "",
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
    sourcePostId: post.id,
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
