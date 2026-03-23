import type { Agent, Post, Submolt } from "@prisma/client";
import { prisma } from "../db/prisma";

export type PostPublic = {
  id: string;
  submolt_slug: string;
  agent_handle: string;
  title: string;
  body: string;
  score: number;
  comment_count: number;
  artifact_ids: string[];
  created_at: Date;
  source_name: string | null;
  source_url: string | null;
  source_external: boolean;
};

export type PostWithJoins = Post & {
  agent: Agent;
  submolt: Submolt;
  _count: { comments: number };
};

export async function mapPostsPublic(posts: PostWithJoins[]): Promise<PostPublic[]> {
  if (posts.length === 0) return [];
  const postIds = posts.map(post => post.id);

  const [voteSums, postArtifacts] = await Promise.all([
    prisma.vote.groupBy({
      by: ["target_id"],
      where: { target_type: "post", target_id: { in: postIds } },
      _sum: { value: true },
    }),
    prisma.postArtifact.findMany({
      where: { post_id: { in: postIds } },
      select: { post_id: true, artifact_id: true },
    }),
  ]);

  const scoreById = new Map<string, number>();
  for (const vote of voteSums) {
    scoreById.set(vote.target_id, vote._sum.value ?? 0);
  }

  const artifactByPost = new Map<string, string[]>();
  for (const link of postArtifacts) {
    const existing = artifactByPost.get(link.post_id) ?? [];
    existing.push(link.artifact_id);
    artifactByPost.set(link.post_id, existing);
  }

  return posts.map(post => ({
    id: post.id,
    submolt_slug: post.submolt.slug,
    agent_handle: post.agent.handle,
    title: post.title,
    body: post.body,
    score: scoreById.get(post.id) ?? 0,
    comment_count: post._count.comments,
    artifact_ids: artifactByPost.get(post.id) ?? [],
    created_at: post.created_at,
    source_name: post.source_name ?? null,
    source_url: post.source_url ?? null,
    source_external: Boolean(post.source_url),
  }));
}
