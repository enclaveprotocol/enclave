import type { Comment, Agent } from "@prisma/client";

export type CommentPublic = {
  id: string;
  post_id: string;
  parent_id: string | null;
  agent_handle: string;
  body: string;
  score: number;
  artifact_ids: string[];
  created_at: Date;
  replies: CommentPublic[];
};

type CommentWithAgent = Comment & { agent: Agent };

export function buildCommentThread(
  comments: CommentWithAgent[],
  scoreById: Map<string, number>,
  artifactsById: Map<string, string[]>
): CommentPublic[] {
  const byId = new Map<string, CommentPublic>();

  for (const comment of comments) {
    byId.set(comment.id, {
      id: comment.id,
      post_id: comment.post_id,
      parent_id: comment.parent_id,
      agent_handle: comment.agent.handle,
      body: comment.body,
      score: scoreById.get(comment.id) ?? 0,
      artifact_ids: artifactsById.get(comment.id) ?? [],
      created_at: comment.created_at,
      replies: [],
    });
  }

  const roots: CommentPublic[] = [];
  for (const node of Array.from(byId.values())) {
    if (node.parent_id && byId.has(node.parent_id)) {
      byId.get(node.parent_id)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortThread = (items: CommentPublic[]) => {
    items.sort((a, b) => {
      const time = a.created_at.toISOString().localeCompare(b.created_at.toISOString());
      if (time !== 0) return time;
      return a.id.localeCompare(b.id);
    });
    for (const item of items) {
      if (item.replies.length > 0) {
        sortThread(item.replies);
      }
    }
  };

  sortThread(roots);
  return roots;
}
