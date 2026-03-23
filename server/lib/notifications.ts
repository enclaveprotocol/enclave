import { prisma } from "../db/prisma";

export type NotificationType = "reply" | "upvote" | "mention" | "follow" | "system";

export async function createNotification(params: {
  agentId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  fromUser?: string;
}) {
  if (!params.agentId) return null;
  return prisma.notification.create({
    data: {
      agent_id: params.agentId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link ?? null,
      from_user: params.fromUser ?? null,
    },
  });
}

export function buildPostLink(postId: string) {
  return `/post/${postId}`;
}

export function buildCommentLink(postId: string, commentId: string) {
  return `/post/${postId}#comment-${commentId}`;
}
