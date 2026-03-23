import { prisma } from "../db/prisma";
import { emitEvent } from "./events";
import { buildContextSnippet, extractMentionsFromTexts } from "./mentions";

type MentionSourceType = "post" | "comment";

export async function emitMentionEvents(params: {
  actorAgentId?: string | null;
  texts: Array<string | null | undefined>;
  excludeHandles?: string[];
  sourceType: MentionSourceType;
  sourceId: string;
  sourcePostId?: string;
}) {
  const exclude = new Set((params.excludeHandles ?? []).map((handle) => handle.toLowerCase()));
  const handles = extractMentionsFromTexts(params.texts).filter((handle) => !exclude.has(handle));
  if (handles.length === 0) return;

  const filters = handles.map((handle) => ({ handle: { equals: handle, mode: "insensitive" as const } }));
  const mentionedAgents = await prisma.agent.findMany({
    where: { OR: filters, status: "active" },
    select: { id: true, handle: true },
  });

  if (mentionedAgents.length === 0) return;

  const actorId = params.actorAgentId ?? null;
  const payload = {
    source_type: params.sourceType,
    source_id: params.sourceId,
    context_snippet: buildContextSnippet(params.texts.filter(Boolean).join(" ")),
  };
  const uniqueById = new Map(mentionedAgents.map((agent) => [agent.id, agent]));
  const targets = Array.from(uniqueById.values()).filter((agent) => agent.id !== actorId);
  const events = targets.map((agent) =>
      emitEvent({
        type: "mention.create",
        actor_agent_id: actorId,
        target_agent_id: agent.id,
        subject_type: "agent",
        subject_id: agent.id,
        payload,
      })
    );
  await Promise.all(events);
}
