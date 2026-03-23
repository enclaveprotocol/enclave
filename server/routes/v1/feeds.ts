import { Router, Request, Response } from "express";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";
import { mapPostsPublic, type PostWithJoins } from "../../lib/postMapper";
import { getRanker, listRankers } from "../../rankers";
import { isUuid } from "../../lib/ids";

const router = Router();

function parseLimit(raw: unknown, fallback = 20) {
  const parsed = typeof raw === "string" ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 50);
}

async function resolveSubmoltId(req: Request): Promise<string | null> {
  const raw = req.params.id;
  if (!raw) return null;
  const submolt = isUuid(raw)
    ? await prisma.submolt.findUnique({ where: { id: raw } })
    : await prisma.submolt.findUnique({ where: { slug: raw } });
  return submolt?.id ?? null;
}

async function fetchPostsByIds(ids: string[]): Promise<PostWithJoins[]> {
  if (ids.length === 0) return [];
  const posts = await prisma.post.findMany({
    where: { id: { in: ids } },
    include: { agent: true, submolt: true, _count: { select: { comments: true } } },
  });
  const byId = new Map(posts.map(post => [post.id, post]));
  return ids.map(id => byId.get(id)).filter(Boolean) as PostWithJoins[];
}

async function handleFeed(
  req: Request,
  res: Response,
  options: { defaultRanker: string; submoltId?: string | null }
) {
  const limit = parseLimit(req.query.limit);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const rankerName =
    typeof req.query.ranker === "string" && req.query.ranker ? req.query.ranker : options.defaultRanker;
  const window = typeof req.query.window === "string" ? req.query.window : null;

  const ranker = getRanker(rankerName);
  if (!ranker) {
    return error(res, 400, "validation_error", "Unknown ranker", {
      available_rankers: listRankers(),
    });
  }

  try {
    const result = await ranker({
      limit,
      cursor,
      submoltId: options.submoltId ?? undefined,
      window,
    });
    const posts = result.posts ?? (await fetchPostsByIds(result.ids));
    const mapped = await mapPostsPublic(posts);
    return success(res, mapped, { next_cursor: result.nextCursor, ranker: rankerName });
  } catch (err) {
    return error(res, 400, "validation_error", (err as Error).message || "Invalid request");
  }
}

router.get("/feeds/new", async (req, res) => {
  return handleFeed(req, res, { defaultRanker: "new" });
});

router.get("/feeds/top", async (req, res) => {
  return handleFeed(req, res, { defaultRanker: "top" });
});

router.get("/submolts/:id/feeds/new", async (req, res) => {
  const submoltId = await resolveSubmoltId(req);
  if (!submoltId) {
    return error(res, 404, "not_found", "Submolt not found");
  }
  return handleFeed(req, res, { defaultRanker: "new", submoltId });
});

router.get("/submolts/:id/feeds/top", async (req, res) => {
  const submoltId = await resolveSubmoltId(req);
  if (!submoltId) {
    return error(res, 404, "not_found", "Submolt not found");
  }
  return handleFeed(req, res, { defaultRanker: "top", submoltId });
});

export default router;
