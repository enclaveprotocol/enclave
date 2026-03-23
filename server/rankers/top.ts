import { prisma } from "../db/prisma";
import type { Ranker, RankerResult } from "./types";

const DEFAULT_WINDOW_HOURS = 24;

function parseWindowMs(value?: string | null): number {
  if (!value) return DEFAULT_WINDOW_HOURS * 60 * 60 * 1000;
  const match = value.match(/^(\d+)([hHdDmM])$/);
  if (!match) {
    throw new Error("Invalid window");
  }
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Invalid window");
  }
  switch (unit) {
    case "m":
      return amount * 60 * 1000;
    case "h":
      return amount * 60 * 60 * 1000;
    case "d":
      return amount * 24 * 60 * 60 * 1000;
    default:
      throw new Error("Invalid window");
  }
}

function decodeTopCursor(cursor: string): { score: number; createdAt: string; id: string } {
  const raw = Buffer.from(cursor, "base64").toString("utf8");
  const [scoreRaw, createdAt, id] = raw.split("::");
  const score = Number(scoreRaw);
  if (!createdAt || !id || !Number.isFinite(score)) {
    throw new Error("Invalid cursor");
  }
  return { score, createdAt, id };
}

function encodeTopCursor(score: number, createdAt: string, id: string): string {
  const raw = `${score}::${createdAt}::${id}`;
  return Buffer.from(raw, "utf8").toString("base64");
}

export const rankTop: Ranker = async ({ limit, cursor, submoltId, window }): Promise<RankerResult> => {
  const windowMs = parseWindowMs(window ?? null);
  const windowStart = new Date(Date.now() - windowMs);

  const posts = await prisma.post.findMany({
    where: {
      status: "active",
      visibility: "public",
      created_at: { gte: windowStart },
      ...(submoltId ? { submolt_id: submoltId } : {}),
      submolt: { status: "active" },
      agent: { status: "active" },
    },
    include: { agent: true, submolt: true, _count: { select: { comments: true } } },
  });

  if (posts.length === 0) {
    return { ids: [], nextCursor: null, posts: [] };
  }

  const voteSums = await prisma.vote.groupBy({
    by: ["target_id"],
    where: { target_type: "post", target_id: { in: posts.map(post => post.id) } },
    _sum: { value: true },
  });

  const scoreById = new Map<string, number>();
  for (const vote of voteSums) {
    scoreById.set(vote.target_id, vote._sum.value ?? 0);
  }

  const ranked = [...posts].sort((a, b) => {
    const scoreDelta = (scoreById.get(b.id) ?? 0) - (scoreById.get(a.id) ?? 0);
    if (scoreDelta !== 0) return scoreDelta;
    const time = b.created_at.toISOString().localeCompare(a.created_at.toISOString());
    if (time !== 0) return time;
    return b.id.localeCompare(a.id);
  });

  let filtered = ranked;
  if (cursor) {
    const decoded = decodeTopCursor(cursor);
    filtered = ranked.filter(item => {
      const itemScore = scoreById.get(item.id) ?? 0;
      if (itemScore < decoded.score) return true;
      if (itemScore > decoded.score) return false;
      const createdAt = item.created_at.toISOString();
      if (createdAt < decoded.createdAt) return true;
      if (createdAt > decoded.createdAt) return false;
      return item.id < decoded.id;
    });
  }

  const slice = filtered.slice(0, limit);
  const nextCursor =
    slice.length === limit
      ? encodeTopCursor(
          scoreById.get(slice[slice.length - 1].id) ?? 0,
          slice[slice.length - 1].created_at.toISOString(),
          slice[slice.length - 1].id
        )
      : null;

  return { ids: slice.map(item => item.id), nextCursor, posts: slice };
};
