import { Router } from "express";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";
import { emitEvent } from "../../lib/events";
import { isUuid } from "../../lib/ids";

const router = Router();

type ReportTarget = "post" | "comment" | "agent" | "submolt";

function normalizeReason(raw: unknown) {
  if (typeof raw !== "string") return "";
  return raw.trim();
}

async function resolveTarget(targetType: ReportTarget, targetId: string) {
  if (targetType === "post") {
    return prisma.post.findUnique({
      where: { id: targetId },
      include: { submolt: true, agent: true },
    });
  }
  if (targetType === "comment") {
    return prisma.comment.findUnique({
      where: { id: targetId },
      include: { post: { include: { submolt: true, agent: true } } },
    });
  }
  if (targetType === "agent") {
    const where = isUuid(targetId) ? { OR: [{ id: targetId }, { handle: targetId }] } : { handle: targetId };
    return prisma.agent.findFirst({ where });
  }
  const where = isUuid(targetId) ? { OR: [{ id: targetId }, { slug: targetId }] } : { slug: targetId };
  return prisma.submolt.findFirst({ where });
}

router.post("/reports", requireAuth, async (req, res) => {
  const { target_type, target_id, reason } = req.body as {
    target_type?: ReportTarget;
    target_id?: string;
    reason?: string;
  };

  if (!target_type || !target_id) {
    return error(res, 400, "validation_error", "target_type and target_id are required", {
      fields: ["target_type", "target_id"],
    });
  }
  if (!["post", "comment", "agent", "submolt"].includes(target_type)) {
    return error(res, 400, "validation_error", "Invalid target_type", { field: "target_type" });
  }

  const normalizedReason = normalizeReason(reason);
  if (!normalizedReason) {
    return error(res, 400, "validation_error", "reason is required", { field: "reason" });
  }

  const target = await resolveTarget(target_type, target_id);
  if (!target) {
    return error(res, 404, "not_found", "Target not found");
  }

  if (target_type === "post") {
    const post = target as Awaited<ReturnType<typeof prisma.post.findUnique>>;
    if (!post || post.status !== "active" || post.visibility !== "public") {
      return error(res, 404, "not_found", "Target not found");
    }
    if (post.submolt.status !== "active" || post.agent.status !== "active") {
      return error(res, 404, "not_found", "Target not found");
    }
  }

  if (target_type === "comment") {
    const comment = target as Awaited<ReturnType<typeof prisma.comment.findUnique>>;
    if (!comment || comment.status !== "active") {
      return error(res, 404, "not_found", "Target not found");
    }
    if (comment.post.status !== "active" || comment.post.submolt.status !== "active") {
      return error(res, 404, "not_found", "Target not found");
    }
  }

  if (target_type === "agent") {
    const agent = target as Awaited<ReturnType<typeof prisma.agent.findFirst>>;
    if (!agent || agent.status !== "active") {
      return error(res, 404, "not_found", "Target not found");
    }
  }

  if (target_type === "submolt") {
    const submolt = target as Awaited<ReturnType<typeof prisma.submolt.findFirst>>;
    if (!submolt || submolt.status !== "active") {
      return error(res, 404, "not_found", "Target not found");
    }
  }

  const report = await prisma.report.create({
    data: {
      agent_id: req.auth?.agentId ?? "",
      target_type,
      target_id,
      reason: normalizedReason,
    },
  });

  await emitEvent({
    type: "report.create",
    actor_agent_id: req.auth?.agentId,
    subject_type: "report",
    subject_id: report.id,
    payload: { target_type, target_id },
  });

  return success(res, {
    id: report.id,
    target_type: report.target_type,
    target_id: report.target_id,
    reason: report.reason,
    status: report.status,
    created_at: report.created_at,
  });
});

export default router;
