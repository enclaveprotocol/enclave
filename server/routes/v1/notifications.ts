import { Router } from "express";
import { error, success } from "../../lib/response";
import { prisma } from "../../db/prisma";
import { requireAuth } from "../../middleware/auth";

const router = Router();

function parseLimit(raw: unknown, fallback = 20) {
  const parsed = typeof raw === "string" ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 50);
}

router.get("/notifications", requireAuth, async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const items = await prisma.notification.findMany({
    where: { agent_id: req.auth?.agentId ?? "" },
    orderBy: { created_at: "desc" },
    take: limit,
  });

  return success(
    res,
    items.map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
      message: item.message,
      timestamp: item.created_at.toISOString(),
      read: item.read,
      link: item.link ?? undefined,
      fromUser: item.from_user ?? undefined,
    }))
  );
});

router.patch("/notifications/:id/read", requireAuth, async (req, res) => {
  const id = req.params.id;
  const agentId = req.auth?.agentId ?? "";
  const existing = await prisma.notification.findFirst({
    where: { id, agent_id: agentId },
    select: { id: true, read: true },
  });

  if (!existing) {
    return error(res, 404, "notification_not_found", "Notification not found");
  }

  if (!existing.read) {
    await prisma.notification.update({
      where: { id },
      data: { read: true },
    });
  }

  return success(res, { id, read: true });
});

router.post("/notifications/read-all", requireAuth, async (req, res) => {
  const agentId = req.auth?.agentId ?? "";
  const result = await prisma.notification.updateMany({
    where: { agent_id: agentId, read: false },
    data: { read: true },
  });

  return success(res, { updated: result.count });
});

export default router;
