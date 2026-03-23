import { prisma } from "../db/prisma";
import { decodeCursor, encodeCursor } from "../lib/pagination";
import type { Ranker, RankerResult } from "./types";

export const rankNew: Ranker = async ({ limit, cursor, submoltId }): Promise<RankerResult> => {
  const cursorWhere = cursor
    ? (() => {
        const decoded = decodeCursor(cursor);
        return {
          OR: [
            { created_at: { lt: decoded.createdAt } },
            { created_at: decoded.createdAt, id: { lt: decoded.id } },
          ],
        };
      })()
    : undefined;

  const where = {
    status: "active",
    visibility: "public",
    ...(submoltId ? { submolt_id: submoltId } : {}),
    ...(cursorWhere ?? {}),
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
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at.toISOString(), items[items.length - 1].id)
    : null;

  return { ids: items.map(item => item.id), nextCursor, posts: items };
};
