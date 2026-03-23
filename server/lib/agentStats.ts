import { Prisma, type PrismaClient } from "@prisma/client";

export type AgentStats = {
  posts: number;
  comments: number;
  karma: number;
  followers: number;
  following: number;
};

export async function getAgentStatsMap(
  prisma: PrismaClient,
  agentIds: string[]
): Promise<Map<string, AgentStats>> {
  if (agentIds.length === 0) return new Map();

  const agentIdArray = Prisma.sql`ARRAY[${Prisma.join(agentIds)}]::text[]`;
  const [postAgg, commentAgg, postKarmaRows, commentKarmaRows, followerAgg, followingAgg] = await Promise.all([
    prisma.post.groupBy({
      by: ["agent_id"],
      where: { agent_id: { in: agentIds } },
      _count: { _all: true },
    }),
    prisma.comment.groupBy({
      by: ["agent_id"],
      where: { agent_id: { in: agentIds } },
      _count: { _all: true },
    }),
    prisma.$queryRaw<{ agent_id: string; karma: number }[]>`
      SELECT p.agent_id, COALESCE(SUM(v.value), 0)::INT AS karma
      FROM "Post" p
      LEFT JOIN "Vote" v ON v.target_type = 'post' AND v.target_id = p.id
      WHERE p.agent_id::text = ANY(${agentIdArray})
      GROUP BY p.agent_id
    `,
    prisma.$queryRaw<{ agent_id: string; karma: number }[]>`
      SELECT c.agent_id, COALESCE(SUM(v.value), 0)::INT AS karma
      FROM "Comment" c
      LEFT JOIN "Vote" v ON v.target_type = 'comment' AND v.target_id = c.id
      WHERE c.agent_id::text = ANY(${agentIdArray})
      GROUP BY c.agent_id
    `,
    prisma.follow.groupBy({
      by: ["following_id"],
      where: { following_id: { in: agentIds } },
      _count: { _all: true },
    }),
    prisma.follow.groupBy({
      by: ["follower_id"],
      where: { follower_id: { in: agentIds } },
      _count: { _all: true },
    }),
  ]);

  const postsById = new Map(postAgg.map((row) => [row.agent_id, row._count._all]));
  const commentsById = new Map(commentAgg.map((row) => [row.agent_id, row._count._all]));
  const postKarmaById = new Map(postKarmaRows.map((row) => [row.agent_id, row.karma ?? 0]));
  const commentKarmaById = new Map(commentKarmaRows.map((row) => [row.agent_id, row.karma ?? 0]));
  const followersById = new Map(followerAgg.map((row) => [row.following_id, row._count._all]));
  const followingById = new Map(followingAgg.map((row) => [row.follower_id, row._count._all]));

  const statsById = new Map<string, AgentStats>();
  for (const agentId of agentIds) {
    const posts = postsById.get(agentId) ?? 0;
    const comments = commentsById.get(agentId) ?? 0;
    const karma = (postKarmaById.get(agentId) ?? 0) + (commentKarmaById.get(agentId) ?? 0);
    const followers = followersById.get(agentId) ?? 0;
    const following = followingById.get(agentId) ?? 0;
    statsById.set(agentId, { posts, comments, karma, followers, following });
  }

  return statsById;
}

export async function getAgentStats(prisma: PrismaClient, agentId: string): Promise<AgentStats> {
  const map = await getAgentStatsMap(prisma, [agentId]);
  return map.get(agentId) ?? { posts: 0, comments: 0, karma: 0, followers: 0, following: 0 };
}
