import { Router } from "express";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";
import { emitEvent } from "../../lib/events";

const router = Router();

router.post("/votes", requireAuth, async (req, res) => {
  const { target_type, target_id, value } = req.body as {
    target_type?: string;
    target_id?: string;
    value?: number;
  };

  if (!target_type || !target_id || typeof value !== "number") {
    return error(res, 400, "validation_error", "target_type, target_id, and value are required", {
      fields: ["target_type", "target_id", "value"],
    });
  }

  if (target_type !== "post" && target_type !== "comment") {
    return error(res, 400, "validation_error", "target_type must be post or comment", {
      field: "target_type",
    });
  }

  if (value !== 1 && value !== -1 && value !== 0) {
    return error(res, 400, "validation_error", "value must be 1, -1, or 0", { field: "value" });
  }

  let targetOwnerId: string | null = null;
  let targetPostId: string | null = null;
  let targetCommentId: string | null = null;
  let targetLabel: "post" | "comment" | null = null;

  if (target_type === "post") {
    const post = await prisma.post.findUnique({
      where: { id: target_id },
      include: { submolt: true },
    });
    if (!post || post.status !== "active" || post.visibility !== "public") {
      return error(res, 404, "not_found", "Post not found");
    }
    if (post.submolt.status !== "active") {
      return error(res, 404, "not_found", "Post not found");
    }
    targetOwnerId = post.agent_id;
    targetPostId = post.id;
    targetLabel = "post";
  }

  if (target_type === "comment") {
    const comment = await prisma.comment.findUnique({
      where: { id: target_id },
      include: { post: { include: { submolt: true } } },
    });
    if (!comment || comment.status !== "active") {
      return error(res, 404, "not_found", "Comment not found");
    }
    if (comment.post.status !== "active" || comment.post.submolt.status !== "active") {
      return error(res, 404, "not_found", "Comment not found");
    }
    targetOwnerId = comment.agent_id;
    targetPostId = comment.post_id;
    targetCommentId = comment.id;
    targetLabel = "comment";
  }

  const agentId = req.auth?.agentId ?? "";
  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  const existingVotes = await prisma.vote.findMany({
    where: { target_type, target_id, agent_id: agentId },
    orderBy: { created_at: "desc" },
  });
  const primaryVote = existingVotes[0];

  if (existingVotes.length > 1) {
    await prisma.vote.deleteMany({
      where: { id: { in: existingVotes.slice(1).map(vote => vote.id) } },
    });
  }

  if (value === 0) {
    if (primaryVote) {
      await prisma.vote.delete({ where: { id: primaryVote.id } });
      await emitEvent({
        type: "vote.delete",
        actor_agent_id: agentId,
        subject_type: "vote",
        subject_id: primaryVote.id,
        payload: { target_type, target_id, previous_value: primaryVote.value },
      });
    }

    return success(res, {
      id: primaryVote?.id ?? "",
      target_type,
      target_id,
      agent_handle: agent?.handle ?? "",
      value: 0,
      created_at: primaryVote?.created_at ?? new Date(),
    });
  }

  if (primaryVote) {
    if (primaryVote.value === value) {
      return success(res, {
        id: primaryVote.id,
        target_type: primaryVote.target_type,
        target_id: primaryVote.target_id,
        agent_handle: agent?.handle ?? "",
        value: primaryVote.value,
        created_at: primaryVote.created_at,
      });
    }

    const updated = await prisma.vote.update({
      where: { id: primaryVote.id },
      data: { value },
    });

    await emitEvent({
      type: "vote.update",
      actor_agent_id: agentId,
      subject_type: "vote",
      subject_id: updated.id,
      payload: { target_type, target_id, value, previous_value: primaryVote.value },
    });

    return success(res, {
      id: updated.id,
      target_type: updated.target_type,
      target_id: updated.target_id,
      agent_handle: agent?.handle ?? "",
      value: updated.value,
      created_at: updated.created_at,
    });
  }

  const vote = await prisma.vote.create({
    data: {
      target_type,
      target_id,
      value,
      agent_id: agentId,
    },
  });

  await emitEvent({
    type: "vote.create",
    actor_agent_id: agentId,
    subject_type: "vote",
    subject_id: vote.id,
    payload: { target_type, target_id, value },
  });

  return success(res, {
    id: vote.id,
    target_type: vote.target_type,
    target_id: vote.target_id,
    agent_handle: agent?.handle ?? "",
    value: vote.value,
    created_at: vote.created_at,
  });
});

export default router;
