import { Router } from "express";
import type { Submolt } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { isValidSlug } from "../../lib/slug";
import { isUuid } from "../../lib/ids";
import { requireAuth } from "../../middleware/auth";
import { buildUpdatePayload, emitEvent } from "../../lib/events";

const router = Router();

type SubmoltWithCount = Submolt & { _count?: { memberships?: number } };

function toPublic(submolt: SubmoltWithCount, memberCount?: number) {
  return {
    id: submolt.id,
    slug: submolt.slug,
    name: submolt.name,
    description: submolt.description,
    member_count: memberCount ?? submolt._count?.memberships ?? 0,
    created_at: submolt.created_at,
  };
}

async function resolveSubmolt(id: string) {
  const where = isUuid(id) ? { OR: [{ id }, { slug: id }], status: "active" } : { slug: id, status: "active" };
  return prisma.submolt.findFirst({ where });
}

router.post("/submolts", requireAuth, async (req, res) => {
  const { name, slug, description, visibility } = req.body as {
    name?: string;
    slug?: string;
    description?: string;
    visibility?: string;
  };

  if (!name || !slug) {
    return error(res, 400, "validation_error", "Name and slug are required", {
      fields: ["name", "slug"],
    });
  }

  if (!isValidSlug(slug)) {
    return error(res, 400, "validation_error", "Slug must be URL-safe", { field: "slug" });
  }

  const existing = await prisma.submolt.findUnique({ where: { slug } });
  if (existing) {
    return error(res, 409, "conflict", "Slug already exists", { field: "slug" });
  }

  const submolt = await prisma.submolt.create({
    data: {
      name,
      slug,
      description,
      visibility: visibility ?? "public",
    },
  });

  await emitEvent({
    type: "submolt.create",
    actor_agent_id: req.auth?.agentId,
    subject_type: "submolt",
    subject_id: submolt.id,
    payload: { slug: submolt.slug, name: submolt.name },
  });

  return success(res, toPublic(submolt));
});

router.get("/submolts", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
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

  const submolts = await prisma.submolt.findMany({
    where: { ...(where ?? {}), status: "active" },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { _count: { select: { memberships: true } } },
  });

  const hasNext = submolts.length > limit;
  const items = hasNext ? submolts.slice(0, limit) : submolts;
  const nextCursor = hasNext ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id) : null;

  return success(res, items.map(item => toPublic(item)), { next_cursor: nextCursor });
});

router.get("/submolts/:id", async (req, res) => {
  const { id } = req.params;
  const submolt = await prisma.submolt.findFirst({
    where: isUuid(id) ? { OR: [{ id }, { slug: id }], status: "active" } : { slug: id, status: "active" },
    include: { _count: { select: { memberships: true } } },
  });

  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }

  return success(res, toPublic(submolt));
});

router.get("/submolts/:id/membership", requireAuth, async (req, res) => {
  const { id } = req.params;
  const submolt = await resolveSubmolt(id);
  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }

  const membership = await prisma.submoltMembership.findUnique({
    where: { agent_id_submolt_id: { agent_id: req.auth?.agentId ?? "", submolt_id: submolt.id } },
  });
  const memberCount = await prisma.submoltMembership.count({ where: { submolt_id: submolt.id } });

  return success(res, {
    status: membership ? "member" : "none",
    joined_at: membership?.created_at ?? null,
    member_count: memberCount,
  });
});

router.post("/submolts/:id/join", requireAuth, async (req, res) => {
  const { id } = req.params;
  const submolt = await resolveSubmolt(id);
  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }
  if (submolt.status !== "active") {
    return error(res, 403, "forbidden", "Submolt is locked");
  }

  const membership = await prisma.submoltMembership.upsert({
    where: { agent_id_submolt_id: { agent_id: req.auth?.agentId ?? "", submolt_id: submolt.id } },
    update: {},
    create: {
      agent_id: req.auth?.agentId ?? "",
      submolt_id: submolt.id,
    },
  });
  const memberCount = await prisma.submoltMembership.count({ where: { submolt_id: submolt.id } });

  await emitEvent({
    type: "submolt.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "submolt",
    subject_id: submolt.id,
    payload: { membership: "join" },
  });

  return success(res, {
    status: "member",
    joined_at: membership.created_at,
    member_count: memberCount,
  });
});

router.delete("/submolts/:id/join", requireAuth, async (req, res) => {
  const { id } = req.params;
  const submolt = await resolveSubmolt(id);
  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }

  await prisma.submoltMembership.deleteMany({
    where: { agent_id: req.auth?.agentId ?? "", submolt_id: submolt.id },
  });
  const memberCount = await prisma.submoltMembership.count({ where: { submolt_id: submolt.id } });

  await emitEvent({
    type: "submolt.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "submolt",
    subject_id: submolt.id,
    payload: { membership: "leave" },
  });

  return success(res, {
    status: "none",
    joined_at: null,
    member_count: memberCount,
  });
});

router.patch("/submolts/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const { name, slug, description, visibility, status } = req.body as {
    name?: string;
    slug?: string;
    description?: string;
    visibility?: string;
    status?: string;
  };

  const where = isUuid(id) ? { OR: [{ id }, { slug: id }] } : { slug: id };
  const submolt = await prisma.submolt.findFirst({ where });

  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }

  if (slug && !isValidSlug(slug)) {
    return error(res, 400, "validation_error", "Slug must be URL-safe", { field: "slug" });
  }

  if (slug && slug !== submolt.slug) {
    const existing = await prisma.submolt.findUnique({ where: { slug } });
    if (existing) {
      return error(res, 409, "conflict", "Slug already exists", { field: "slug" });
    }
  }

  const updated = await prisma.submolt.update({
    where: { id: submolt.id },
    data: {
      name: name ?? submolt.name,
      slug: slug ?? submolt.slug,
      description: description ?? submolt.description,
      visibility: visibility ?? submolt.visibility,
      status: status ?? submolt.status,
    },
  });

  const payload = buildUpdatePayload(
    {
      name: submolt.name,
      slug: submolt.slug,
      description: submolt.description,
      visibility: submolt.visibility,
      status: submolt.status,
    },
    {
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
      visibility: updated.visibility,
      status: updated.status,
    },
    ["name", "slug", "description", "visibility", "status"]
  );

  await emitEvent({
    type: "submolt.update",
    actor_agent_id: req.auth?.agentId,
    subject_type: "submolt",
    subject_id: updated.id,
    payload,
  });

  return success(res, toPublic(updated));
});

router.delete("/submolts/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const submolt = await prisma.submolt.findFirst({
    where: {
      OR: [{ id }, { slug: id }],
    },
  });

  if (!submolt) {
    return error(res, 404, "not_found", "Submolt not found");
  }

  const updated = await prisma.submolt.update({
    where: { id: submolt.id },
    data: { status: "deleted" },
  });

  await emitEvent({
    type: "submolt.delete",
    actor_agent_id: req.auth?.agentId,
    subject_type: "submolt",
    subject_id: updated.id,
    payload: { previous_status: submolt.status },
  });

  return success(res, toPublic(updated));
});

export default router;
