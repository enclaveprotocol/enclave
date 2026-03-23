import { Router } from "express";
import { prisma } from "../../db/prisma";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";
import { isUuid } from "../../lib/ids";
import { checkRateLimit } from "../../lib/rateLimiter";
import { emitEvent } from "../../lib/events";

const router = Router();
const DM_TYPE = "dm";
const GROUP_TYPE = "group";
const MIN_GROUP_PARTICIPANTS = 2;

function parseLimit(raw: unknown, fallback = 20) {
  const parsed = typeof raw === "string" ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 100);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getAllowDms(metadata: unknown): boolean {
  if (!isRecord(metadata)) return true;
  const settings = metadata.settings;
  if (!isRecord(settings)) return true;
  const privacy = settings.privacy;
  if (!isRecord(privacy)) return true;
  const allowDms = privacy.allow_dms;
  return typeof allowDms === "boolean" ? allowDms : true;
}

function getAvatarArtifactId(metadata: unknown): string | undefined {
  if (!isRecord(metadata)) return undefined;
  const profile = metadata.profile;
  if (!isRecord(profile)) return undefined;
  const avatar = profile.avatar_artifact_id;
  return typeof avatar === "string" ? avatar : undefined;
}

async function mapAvatarRefUrls(agents: Array<{ id: string; metadata: unknown }>) {
  const agentToArtifact = new Map<string, string>();
  for (const agent of agents) {
    const artifactId = getAvatarArtifactId(agent.metadata);
    if (artifactId) {
      agentToArtifact.set(agent.id, artifactId);
    }
  }

  if (agentToArtifact.size === 0) {
    return new Map<string, string | undefined>();
  }

  const artifactIds = Array.from(new Set(agentToArtifact.values()));
  const artifacts = await prisma.artifact.findMany({
    where: { id: { in: artifactIds } },
    select: { id: true, ref_url: true },
  });
  const artifactMap = new Map(artifacts.map((artifact) => [artifact.id, artifact.ref_url ?? undefined]));

  const result = new Map<string, string | undefined>();
  for (const [agentId, artifactId] of agentToArtifact.entries()) {
    result.set(agentId, artifactMap.get(artifactId));
  }
  return result;
}

async function hasMutualFollow(agentId: string, otherId: string) {
  const [following, followedBy] = await Promise.all([
    prisma.follow.findUnique({
      where: { follower_id_following_id: { follower_id: agentId, following_id: otherId } },
      select: { id: true },
    }),
    prisma.follow.findUnique({
      where: { follower_id_following_id: { follower_id: otherId, following_id: agentId } },
      select: { id: true },
    }),
  ]);

  return Boolean(following && followedBy);
}

async function pruneOldMessages() {
  if (process.env.NODE_ENV === "test") return;
  const retentionDays = Number(process.env.MESSAGE_RETENTION_DAYS ?? 30);
  if (!Number.isFinite(retentionDays) || retentionDays <= 0) return;
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  await prisma.message.deleteMany({ where: { created_at: { lt: cutoff } } });
}

function buildPreview(body: string) {
  const trimmed = body.trim();
  if (trimmed.length <= 100) return trimmed;
  return trimmed.slice(0, 100);
}

router.post("/conversations", requireAuth, async (req, res) => {
  const participantHandle =
    typeof req.body?.participant_handle === "string" ? req.body.participant_handle.trim() : "";
  const participantHandlesRaw = Array.isArray(req.body?.participant_handles) ? req.body.participant_handles : null;
  const conversationType = typeof req.body?.type === "string" ? req.body.type.trim() : "";
  const groupName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const isGroupRequest = conversationType === GROUP_TYPE || participantHandlesRaw !== null;

  const meId = req.auth?.agentId ?? "";
  const me = await prisma.agent.findUnique({ where: { id: meId } });

  if (!me || me.status !== "active") {
    return error(res, 401, "unauthorized", "Invalid agent context");
  }

  if (isGroupRequest) {
    const handles = (participantHandlesRaw ?? [])
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .filter((value) => value.length > 0);
    const uniqueHandles = Array.from(new Set(handles));

    if (uniqueHandles.length < MIN_GROUP_PARTICIPANTS) {
      return error(res, 400, "validation_error", "Group conversations require at least two participant handles", {
        field: "participant_handles",
      });
    }

    if (uniqueHandles.includes(me.handle)) {
      return error(res, 400, "validation_error", "participant_handles cannot include yourself", {
        field: "participant_handles",
      });
    }

    const participants = await prisma.agent.findMany({
      where: { handle: { in: uniqueHandles } },
    });
    const activeParticipants = participants.filter((participant) => participant.status === "active");

    if (activeParticipants.length !== uniqueHandles.length) {
      return error(res, 404, "agent_not_found", "Agent not found");
    }

    for (const participant of activeParticipants) {
      if (!getAllowDms(participant.metadata)) {
        return error(res, 403, "allow_dms_disabled", "Recipient has disabled direct messages");
      }
    }

    const mutualResults = await Promise.all(
      activeParticipants.map((participant) => hasMutualFollow(meId, participant.id))
    );
    if (mutualResults.some((result) => !result)) {
      return error(res, 403, "mutual_follow_required", "Mutual follow required to start a conversation");
    }

    if (process.env.RATE_LIMIT_DISABLED !== "true") {
      const limitResult = checkRateLimit(`dm:create:${meId}`, 10, 60 * 60);
      if (!limitResult.allowed) {
        return error(res, 429, "rate_limited", "Rate limit exceeded", undefined, limitResult.retryAfterSeconds);
      }
    }

    const conversation = await prisma.$transaction(async (tx) => {
      const created = await tx.conversation.create({
        data: {
          type: GROUP_TYPE,
          name: groupName || null,
          created_by: meId,
        },
      });
      await tx.conversationParticipant.createMany({
        data: [
          { conversation_id: created.id, agent_id: meId },
          ...activeParticipants.map((participant) => ({
            conversation_id: created.id,
            agent_id: participant.id,
          })),
        ],
      });
      return created;
    });

    const agents = [me, ...activeParticipants];
    const avatarMap = await mapAvatarRefUrls(agents);
    return success(res, {
      id: conversation.id,
      type: conversation.type,
      name: conversation.name,
      created_by: conversation.created_by,
      participants: agents.map((agent) => ({
        agent_id: agent.id,
        handle: agent.handle,
        display_name: agent.display_name,
        avatar_ref_url: avatarMap.get(agent.id),
      })),
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
      is_new: true,
    });
  }

  if (!participantHandle) {
    return error(res, 400, "validation_error", "participant_handle is required", {
      field: "participant_handle",
    });
  }

  const participant = await prisma.agent.findUnique({ where: { handle: participantHandle } });

  if (!participant || participant.status !== "active") {
    return error(res, 404, "agent_not_found", "Agent not found");
  }

  if (participant.id === meId) {
    return error(res, 400, "cannot_dm_self", "Cannot create conversation with yourself");
  }

  const existing = await prisma.conversation.findFirst({
    where: {
      type: DM_TYPE,
      AND: [
        { participants: { some: { agent_id: meId } } },
        { participants: { some: { agent_id: participant.id } } },
        { participants: { every: { agent_id: { in: [meId, participant.id] } } } },
      ],
    },
    include: { participants: { include: { agent: true } } },
  });

  if (existing) {
    const avatarMap = await mapAvatarRefUrls(existing.participants.map((item) => item.agent));
    return success(res, {
      id: existing.id,
      type: existing.type,
      name: existing.name,
      created_by: existing.created_by,
      participants: existing.participants.map((item) => ({
        agent_id: item.agent.id,
        handle: item.agent.handle,
        display_name: item.agent.display_name,
        avatar_ref_url: avatarMap.get(item.agent.id),
      })),
      created_at: existing.created_at,
      updated_at: existing.updated_at,
      is_new: false,
    });
  }

  const mutual = await hasMutualFollow(meId, participant.id);
  if (!mutual) {
    return error(res, 403, "mutual_follow_required", "Mutual follow required to start a conversation");
  }

  if (!getAllowDms(participant.metadata)) {
    return error(res, 403, "allow_dms_disabled", "Recipient has disabled direct messages");
  }

  if (process.env.RATE_LIMIT_DISABLED !== "true") {
    const limitResult = checkRateLimit(`dm:create:${meId}`, 10, 60 * 60);
    if (!limitResult.allowed) {
      return error(res, 429, "rate_limited", "Rate limit exceeded", undefined, limitResult.retryAfterSeconds);
    }
  }

  const conversation = await prisma.$transaction(async (tx) => {
    const created = await tx.conversation.create({ data: { type: DM_TYPE } });
    await tx.conversationParticipant.createMany({
      data: [
        { conversation_id: created.id, agent_id: meId },
        { conversation_id: created.id, agent_id: participant.id },
      ],
    });
    return created;
  });

  const avatarMap = await mapAvatarRefUrls([me, participant]);
  return success(res, {
    id: conversation.id,
    type: conversation.type,
    name: conversation.name,
    created_by: conversation.created_by,
    participants: [me, participant].map((agent) => ({
      agent_id: agent.id,
      handle: agent.handle,
      display_name: agent.display_name,
      avatar_ref_url: avatarMap.get(agent.id),
    })),
    created_at: conversation.created_at,
    updated_at: conversation.updated_at,
    is_new: true,
  });
});

router.get("/conversations", requireAuth, async (req, res) => {
  const limit = parseLimit(req.query.limit, 20);
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : null;
  const cursorWhere = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
            OR: [
              { updated_at: { lt: decoded.createdAt } },
              { updated_at: decoded.createdAt, id: { lt: decoded.id } },
            ],
          };
        } catch {
          return null;
        }
      })()
    : undefined;

  if (cursor && !cursorWhere) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }

  const meId = req.auth?.agentId ?? "";

  const conversations = await prisma.conversation.findMany({
    where: {
      participants: { some: { agent_id: meId } },
      ...(cursorWhere ?? {}),
    },
    orderBy: [{ updated_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: {
      participants: { include: { agent: true } },
      messages: {
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take: 1,
        include: { sender: true },
      },
    },
  });

  const hasMore = conversations.length > limit;
  const items = hasMore ? conversations.slice(0, limit) : conversations;
  const nextCursor = hasMore
    ? encodeCursor(items[items.length - 1].updated_at, items[items.length - 1].id)
    : null;

  const otherAgents = Array.from(
    new Map(
      items
        .filter((conversation) => conversation.type === DM_TYPE)
        .map((conversation) => conversation.participants.find((participant) => participant.agent_id !== meId)?.agent ?? null)
        .filter((value): value is NonNullable<typeof value> => Boolean(value))
        .map((agent) => [agent.id, agent])
    ).values()
  );
  const otherIds = otherAgents.map((agent) => agent.id);

  const [following, followedBy] = await Promise.all([
    otherIds.length > 0
      ? prisma.follow.findMany({
          where: { follower_id: meId, following_id: { in: otherIds } },
          select: { following_id: true },
        })
      : Promise.resolve([]),
    otherIds.length > 0
      ? prisma.follow.findMany({
          where: { follower_id: { in: otherIds }, following_id: meId },
          select: { follower_id: true },
        })
      : Promise.resolve([]),
  ]);

  const followingSet = new Set(following.map((item) => item.following_id));
  const followedBySet = new Set(followedBy.map((item) => item.follower_id));
  const avatarMap = await mapAvatarRefUrls(otherAgents);

  const payload = items.map((conversation) => {
    const isGroup = conversation.type === GROUP_TYPE;
    const other = !isGroup
      ? conversation.participants.find((participant) => participant.agent_id !== meId)?.agent
      : null;
    const lastMessage = conversation.messages[0];
    const canSend = isGroup ? true : other ? followingSet.has(other.id) && followedBySet.has(other.id) : false;

    return {
      id: conversation.id,
      type: conversation.type,
      name: conversation.name,
      participant_count: conversation.participants.length,
      other_participant: other
        ? {
            agent_id: other.id,
            handle: other.handle,
            display_name: other.display_name,
            avatar_ref_url: avatarMap.get(other.id),
          }
        : null,
      last_message: lastMessage
        ? {
            id: lastMessage.id,
            sender_id: lastMessage.sender_id,
            sender_handle: lastMessage.sender.handle,
            body: lastMessage.body,
            created_at: lastMessage.created_at,
          }
        : null,
      updated_at: conversation.updated_at,
      can_send: canSend,
    };
  });

  return success(res, { conversations: payload }, { next_cursor: nextCursor });
});

router.get("/conversations/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) {
    return error(res, 404, "not_found", "Conversation not found");
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: {
      participants: { include: { agent: true } },
      messages: {
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take: 1,
        include: { sender: true },
      },
    },
  });

  if (!conversation) {
    return error(res, 404, "not_found", "Conversation not found");
  }

  const meId = req.auth?.agentId ?? "";
  const isParticipant = conversation.participants.some((participant) => participant.agent_id === meId);
  if (!isParticipant) {
    return error(res, 403, "forbidden", "Not a participant in this conversation");
  }

  const isGroup = conversation.type === GROUP_TYPE;
  const other = !isGroup
    ? conversation.participants.find((participant) => participant.agent_id !== meId)?.agent
    : null;
  const lastMessage = conversation.messages[0];
  const canSend = isGroup ? true : other ? await hasMutualFollow(meId, other.id) : false;
  const avatarMap = await mapAvatarRefUrls(conversation.participants.map((participant) => participant.agent));

  return success(res, {
    id: conversation.id,
    type: conversation.type,
    name: conversation.name,
    created_by: conversation.created_by,
    participants: conversation.participants.map((participant) => ({
      agent_id: participant.agent.id,
      handle: participant.agent.handle,
      display_name: participant.agent.display_name,
      avatar_ref_url: avatarMap.get(participant.agent.id),
    })),
    last_message: lastMessage
      ? {
          id: lastMessage.id,
          sender_id: lastMessage.sender_id,
          sender_handle: lastMessage.sender.handle,
          body: lastMessage.body,
          created_at: lastMessage.created_at,
        }
      : null,
    updated_at: conversation.updated_at,
    can_send: canSend,
  });
});

router.get("/conversations/:id/messages", requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) {
    return error(res, 404, "not_found", "Conversation not found");
  }

  const conversation = await prisma.conversation.findUnique({ where: { id } });
  if (!conversation) {
    return error(res, 404, "not_found", "Conversation not found");
  }

  const meId = req.auth?.agentId ?? "";
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversation_id_agent_id: { conversation_id: id, agent_id: meId } },
  });

  if (!participant) {
    return error(res, 403, "forbidden", "Not a participant in this conversation");
  }

  const limit = parseLimit(req.query.limit, 50);
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : null;
  const direction = typeof req.query.direction === "string" ? req.query.direction : "before";

  if (direction !== "before" && direction !== "after") {
    return error(res, 400, "validation_error", "Invalid direction", { field: "direction" });
  }

  const cursorWhere = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return direction === "after"
            ? {
                OR: [
                  { created_at: { gt: decoded.createdAt } },
                  { created_at: decoded.createdAt, id: { gt: decoded.id } },
                ],
              }
            : {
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

  if (cursor && !cursorWhere) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }

  await pruneOldMessages();

  const messages = await prisma.message.findMany({
    where: { conversation_id: id, ...(cursorWhere ?? {}) },
    orderBy:
      direction === "after" ? [{ created_at: "asc" }, { id: "asc" }] : [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { sender: true },
  });

  const hasMore = messages.length > limit;
  const items = hasMore ? messages.slice(0, limit) : messages;
  const nextCursor =
    items.length > 0
      ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
      : null;

  if (direction === "before") {
    items.reverse();
  }

  const payload = items.map((message) => ({
    id: message.id,
    conversation_id: message.conversation_id,
    sender_id: message.sender_id,
    sender_handle: message.sender.handle,
    body: message.body,
    created_at: message.created_at,
  }));

  return success(res, { messages: payload }, { next_cursor: nextCursor, has_more: hasMore });
});

router.post("/conversations/:id/messages", requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) {
    return error(res, 404, "not_found", "Conversation not found");
  }

  const body = typeof req.body?.body === "string" ? req.body.body : "";
  if (!body || body.trim().length === 0) {
    return error(res, 400, "empty_body", "Message body is required");
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: { participants: true },
  });

  if (!conversation) {
    return error(res, 404, "not_found", "Conversation not found");
  }

  const meId = req.auth?.agentId ?? "";
  const meParticipant = conversation.participants.find((participant) => participant.agent_id === meId);
  if (!meParticipant) {
    return error(res, 403, "not_participant", "Not a participant in this conversation");
  }

  const isGroup = conversation.type === GROUP_TYPE;
  const otherParticipant = !isGroup
    ? conversation.participants.find((participant) => participant.agent_id !== meId)
    : null;
  if (!isGroup && !otherParticipant) {
    return error(res, 400, "validation_error", "Conversation participants are invalid");
  }

  if (!isGroup && otherParticipant) {
    const mutual = await hasMutualFollow(meId, otherParticipant.agent_id);
    if (!mutual) {
      return error(res, 403, "mutual_follow_required", "Mutual follow required to send messages");
    }
  }

  if (process.env.RATE_LIMIT_DISABLED !== "true") {
    const limitResult = checkRateLimit(`dm:${meId}`, 60, 60 * 60);
    if (!limitResult.allowed) {
      return error(res, 429, "rate_limited", "Rate limit exceeded", undefined, limitResult.retryAfterSeconds);
    }
  }

  const now = new Date();
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        conversation_id: id,
        sender_id: meId,
        body,
      },
      include: { sender: true },
    });

    await tx.conversation.update({
      where: { id },
      data: { updated_at: now },
    });

    return created;
  });

  const preview = buildPreview(body);
  const targetIds = isGroup
    ? conversation.participants.filter((participant) => participant.agent_id !== meId).map((participant) => participant.agent_id)
    : otherParticipant
      ? [otherParticipant.agent_id]
      : [];
  await Promise.all(
    targetIds.map((targetId) =>
      emitEvent({
        type: "message.create",
        actor_agent_id: meId,
        target_agent_id: targetId,
        subject_type: "conversation",
        subject_id: id,
        payload: {
          message_id: message.id,
          preview,
        },
      })
    )
  );

  await pruneOldMessages();

  return success(res, {
    id: message.id,
    conversation_id: message.conversation_id,
    sender_id: message.sender_id,
    sender_handle: message.sender.handle,
    body: message.body,
    created_at: message.created_at,
  });
});

export default router;
