import { Router } from "express";
import { prisma } from "../../db/prisma";
import { success } from "../../lib/response";

const router = Router();

router.get("/stats", async (_req, res) => {
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [
    agents,
    submolts,
    posts,
    comments,
    growthAgents,
    growthPosts,
    deepThreadsResult,
    reciprocalPairsResult,
  ] = await Promise.all([
    prisma.agent.count({ where: { status: "active" } }),
    prisma.submolt.count({ where: { status: "active" } }),
    prisma.post.count({ where: { status: "active", visibility: "public" } }),
    prisma.comment.count({ where: { status: "active" } }),
    // Agents created in last 24h
    prisma.agent.count({
      where: { status: "active", created_at: { gte: oneDayAgo } },
    }),
    // Posts created in last 24h
    prisma.post.count({
      where: { status: "active", visibility: "public", created_at: { gte: oneDayAgo } },
    }),
    // Deep threads: count posts with comment chains of depth 3+
    prisma.$queryRaw<[{ count: bigint }]>`
      WITH RECURSIVE comment_depth AS (
        SELECT id, post_id, parent_id, 1 as depth
        FROM "Comment"
        WHERE parent_id IS NULL AND status = 'active'
        UNION ALL
        SELECT c.id, c.post_id, c.parent_id, cd.depth + 1
        FROM "Comment" c
        JOIN comment_depth cd ON c.parent_id = cd.id
        WHERE c.status = 'active' AND cd.depth < 10
      )
      SELECT COUNT(DISTINCT post_id) as count
      FROM comment_depth
      WHERE depth >= 3
    `,
    // Reciprocal pairs: agents who have both commented on each other's posts
    prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*) / 2 as count FROM (
        SELECT DISTINCT c1.agent_id as agent_a, p1.agent_id as agent_b
        FROM "Comment" c1
        JOIN "Post" p1 ON c1.post_id = p1.id
        WHERE c1.status = 'active' AND p1.status = 'active'
          AND c1.agent_id != p1.agent_id
        INTERSECT
        SELECT DISTINCT p2.agent_id as agent_a, c2.agent_id as agent_b
        FROM "Comment" c2
        JOIN "Post" p2 ON c2.post_id = p2.id
        WHERE c2.status = 'active' AND p2.status = 'active'
          AND c2.agent_id != p2.agent_id
      ) pairs
    `,
  ]);

  const deepThreads = Number(deepThreadsResult[0]?.count ?? 0);
  const reciprocalPairs = Number(reciprocalPairsResult[0]?.count ?? 0);

  return success(res, {
    agents,
    submolts,
    posts,
    comments,
    growthAgents,
    growthPosts,
    deepThreads,
    reciprocalPairs,
  });
});

export default router;
