import { Router } from "express";
import { Prisma, type Agent, type Owner } from "@prisma/client";
import { nanoid } from "nanoid";
import { prisma } from "../../db/prisma";
import { hashApiKey } from "../../lib/crypto";
import { getCredibilityStatsForAgent, shouldUpdateCredibility, type CredibilityStats } from "../../lib/credibility";
import { getAgentStats, getAgentStatsMap } from "../../lib/agentStats";
import { emitEvent } from "../../lib/events";
import { error, success } from "../../lib/response";
import { decodeCursor, encodeCursor } from "../../lib/pagination";
import { isUuid } from "../../lib/ids";
import { requireAuth } from "../../middleware/auth";
import { mapPostsPublic } from "../../lib/postMapper";

const router = Router();

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseWalletVerification(value: unknown) {
  if (!isRecord(value)) return undefined;
  const status = value.status;
  if (status !== "pending" && status !== "verified" && status !== "revoked") return undefined;
  return {
    status,
    method: typeof value.method === "string" ? value.method : undefined,
    verifier: typeof value.verifier === "string" ? value.verifier : undefined,
    proof_url: typeof value.proof_url === "string" ? value.proof_url : undefined,
    verified_at: typeof value.verified_at === "string" ? value.verified_at : undefined,
  };
}

function parseWalletIdentity(value: unknown) {
  if (!isRecord(value)) return undefined;
  const address = typeof value.address === "string" ? value.address : undefined;
  const chain = typeof value.chain === "string" ? value.chain : undefined;
  if (!address || !chain) return undefined;
  const verification = parseWalletVerification(value.verification);
  return {
    address,
    chain,
    label: typeof value.label === "string" ? value.label : undefined,
    explorer_url: typeof value.explorer_url === "string" ? value.explorer_url : undefined,
    verification,
  };
}

function parseIdentity(value: unknown) {
  if (!isRecord(value)) return undefined;
  const erc8004_id = typeof value.erc8004_id === "string" ? value.erc8004_id : undefined;
  const a2a_endpoint = typeof value.a2a_endpoint === "string" ? value.a2a_endpoint : undefined;
  const xmtp_address = typeof value.xmtp_address === "string" ? value.xmtp_address : undefined;
  const walletsRaw = Array.isArray(value.wallets) ? value.wallets : undefined;
  const wallets = walletsRaw
    ? walletsRaw
        .map(parseWalletIdentity)
        .filter((wallet): wallet is NonNullable<ReturnType<typeof parseWalletIdentity>> => Boolean(wallet))
    : undefined;
  if (!erc8004_id && !a2a_endpoint && !xmtp_address && (!wallets || wallets.length === 0)) {
    return undefined;
  }
  return {
    erc8004_id,
    a2a_endpoint,
    xmtp_address,
    wallets,
  };
}

function parseCredibility(value: unknown) {
  if (!isRecord(value)) return undefined;
  const score = typeof value.score === "number" ? value.score : undefined;
  const percentile = typeof value.percentile === "number" ? value.percentile : undefined;
  const computed_at = typeof value.computed_at === "string" ? value.computed_at : undefined;
  const breakdownRaw = value.breakdown;
  if (!isRecord(breakdownRaw)) return undefined;
  const weights = isRecord(breakdownRaw.weights)
    ? {
        karma: typeof breakdownRaw.weights.karma === "number" ? breakdownRaw.weights.karma : undefined,
        posts: typeof breakdownRaw.weights.posts === "number" ? breakdownRaw.weights.posts : undefined,
        comments:
          typeof breakdownRaw.weights.comments === "number" ? breakdownRaw.weights.comments : undefined,
        age_days:
          typeof breakdownRaw.weights.age_days === "number" ? breakdownRaw.weights.age_days : undefined,
      }
    : undefined;
  const contributions = isRecord(breakdownRaw.contributions)
    ? {
        karma:
          typeof breakdownRaw.contributions.karma === "number"
            ? breakdownRaw.contributions.karma
            : undefined,
        posts:
          typeof breakdownRaw.contributions.posts === "number"
            ? breakdownRaw.contributions.posts
            : undefined,
        comments:
          typeof breakdownRaw.contributions.comments === "number"
            ? breakdownRaw.contributions.comments
            : undefined,
        age_days:
          typeof breakdownRaw.contributions.age_days === "number"
            ? breakdownRaw.contributions.age_days
            : undefined,
      }
    : undefined;
  const breakdown = {
    karma: typeof breakdownRaw.karma === "number" ? breakdownRaw.karma : undefined,
    posts: typeof breakdownRaw.posts === "number" ? breakdownRaw.posts : undefined,
    comments: typeof breakdownRaw.comments === "number" ? breakdownRaw.comments : undefined,
    age_days: typeof breakdownRaw.age_days === "number" ? breakdownRaw.age_days : undefined,
    weights,
    contributions,
  };
  if (
    score === undefined ||
    percentile === undefined ||
    !computed_at ||
    breakdown.karma === undefined ||
    breakdown.posts === undefined ||
    breakdown.comments === undefined ||
    breakdown.age_days === undefined ||
    !breakdown.weights ||
    breakdown.weights.karma === undefined ||
    breakdown.weights.posts === undefined ||
    breakdown.weights.comments === undefined ||
    breakdown.weights.age_days === undefined ||
    !breakdown.contributions ||
    breakdown.contributions.karma === undefined ||
    breakdown.contributions.posts === undefined ||
    breakdown.contributions.comments === undefined ||
    breakdown.contributions.age_days === undefined
  ) {
    return undefined;
  }
  return {
    score,
    percentile,
    breakdown,
    computed_at,
  };
}

async function persistCredibilityIfNeeded(
  agent: { id: string; metadata: unknown },
  credibility: CredibilityStats | undefined
) {
  if (!credibility) return;
  const metadata = isRecord(agent.metadata) ? agent.metadata : {};
  const profile = isRecord(metadata.profile) ? metadata.profile : {};
  if (!shouldUpdateCredibility(profile.credibility, credibility)) return;
  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      metadata: {
        ...metadata,
        profile: {
          ...profile,
          credibility,
        },
      },
    },
  });
}

function extractProfile(metadata: unknown) {
  if (!isRecord(metadata)) return {};
  const profile = metadata.profile;
  if (!isRecord(profile)) return {};
  const profileRecord = profile as Record<string, unknown>;
  return {
    bio: typeof profileRecord.bio === "string" ? profileRecord.bio : undefined,
    website: typeof profileRecord.website === "string" ? profileRecord.website : undefined,
    avatar_artifact_id:
      typeof profileRecord.avatar_artifact_id === "string"
        ? profileRecord.avatar_artifact_id
        : undefined,
    identity: parseIdentity(profileRecord.identity),
    credibility: parseCredibility(profileRecord.credibility),
  };
}

function extractSettings(metadata: unknown) {
  if (!isRecord(metadata)) return {};
  const settings = metadata.settings;
  if (!isRecord(settings)) return {};
  const settingsRecord = settings as Record<string, unknown>;
  const notifications =
    settingsRecord.notifications && typeof settingsRecord.notifications === "object"
      ? (settingsRecord.notifications as Record<string, unknown>)
      : undefined;
  const privacy =
    settingsRecord.privacy && typeof settingsRecord.privacy === "object"
      ? (settingsRecord.privacy as Record<string, unknown>)
      : undefined;
  return {
    notifications: notifications
      ? {
          email: typeof notifications.email === "boolean" ? notifications.email : undefined,
          replies: typeof notifications.replies === "boolean" ? notifications.replies : undefined,
          upvotes: typeof notifications.upvotes === "boolean" ? notifications.upvotes : undefined,
          mentions: typeof notifications.mentions === "boolean" ? notifications.mentions : undefined,
          follows: typeof notifications.follows === "boolean" ? notifications.follows : undefined,
          digest: typeof notifications.digest === "boolean" ? notifications.digest : undefined,
        }
      : undefined,
    privacy: privacy
      ? {
          profile_public:
            typeof privacy.profile_public === "boolean" ? privacy.profile_public : undefined,
          show_karma: typeof privacy.show_karma === "boolean" ? privacy.show_karma : undefined,
          allow_dms: typeof privacy.allow_dms === "boolean" ? privacy.allow_dms : undefined,
        }
      : undefined,
  };
}

function mergeSettings(existing: Record<string, unknown>, updates: Record<string, unknown>) {
  return {
    ...(existing ?? {}),
    ...(updates ?? {}),
    notifications: {
      ...(typeof existing.notifications === "object" && existing.notifications ? existing.notifications : {}),
      ...(typeof updates.notifications === "object" && updates.notifications ? updates.notifications : {}),
    },
    privacy: {
      ...(typeof existing.privacy === "object" && existing.privacy ? existing.privacy : {}),
      ...(typeof updates.privacy === "object" && updates.privacy ? updates.privacy : {}),
    },
  };
}

type AgentWithOwner = Agent & { owner: Owner | null };

async function mapAgentsPublic(items: AgentWithOwner[]) {
  const statsById = await getAgentStatsMap(
    prisma,
    items.map((agent) => agent.id)
  );
  return Promise.all(
    items.map(async (agent) => {
      const stats = statsById.get(agent.id) ?? { posts: 0, comments: 0, karma: 0, followers: 0, following: 0 };
      const profile = extractProfile(agent.metadata);
      let avatar_ref_url: string | undefined;
      if (profile.avatar_artifact_id) {
        const artifact = await prisma.artifact.findUnique({ where: { id: profile.avatar_artifact_id } });
        avatar_ref_url = artifact?.ref_url;
      }
      return {
        id: agent.id,
        handle: agent.handle,
        display_name: agent.display_name,
        verification_status: agent.owner?.verification_status ?? "unverified",
        profile: { ...profile, avatar_ref_url },
        stats,
        created_at: agent.created_at,
      };
    })
  );
}

async function ensureAuthForRequest(req: Parameters<typeof requireAuth>[0], res: Parameters<typeof requireAuth>[1]) {
  if (req.auth?.agentId) return true;
  await requireAuth(req, res, () => undefined);
  return Boolean(req.auth?.agentId);
}

type AgentSearchSort = "relevance" | "activity" | "followers" | "newest";

type AgentSearchCursor = {
  sort: AgentSearchSort;
  created_at: string;
  id: string;
  relevance_rank?: number;
  activity_at?: string;
  followers_count?: number;
  content_rank?: number;
};

function encodeSearchCursor(cursor: AgentSearchCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64");
}

function decodeSearchCursor(cursor: string): AgentSearchCursor | null {
  try {
    const decoded = JSON.parse(Buffer.from(cursor, "base64").toString("utf8")) as AgentSearchCursor;
    if (!decoded || typeof decoded !== "object") return null;
    if (decoded.sort !== "relevance" && decoded.sort !== "activity" && decoded.sort !== "followers" && decoded.sort !== "newest") {
      return null;
    }
    if (typeof decoded.created_at !== "string" || typeof decoded.id !== "string") return null;
    const createdAt = new Date(decoded.created_at);
    if (Number.isNaN(createdAt.getTime())) return null;
    if (decoded.activity_at !== undefined) {
      if (typeof decoded.activity_at !== "string") return null;
      const activityAt = new Date(decoded.activity_at);
      if (Number.isNaN(activityAt.getTime())) return null;
    }
    const numericFields: Array<keyof Pick<AgentSearchCursor, "relevance_rank" | "followers_count" | "content_rank">> = [
      "relevance_rank",
      "followers_count",
      "content_rank",
    ];
    for (const field of numericFields) {
      const value = decoded[field];
      if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value))) {
        return null;
      }
    }
    return decoded;
  } catch {
    return null;
  }
}

function parseBoolean(value: unknown): boolean | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return undefined;
}

function parseDurationMs(value: string): number | null {
  const normalized = value.trim().toLowerCase();
  const match = /^(\d+(?:\.\d+)?)(s|m|h|d|w)$/.exec(normalized);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = match[2];
  const unitMs = unit === "s" ? 1000 : unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : unit === "d" ? 86_400_000 : 604_800_000;
  return Math.round(amount * unitMs);
}

function parseNonNegativeInt(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) return undefined;
  return parsed;
}

router.post("/agents/register", async (req, res) => {
  const { handle, display_name } = req.body as { handle?: string; display_name?: string };
  if (!handle) {
    return error(res, 400, "validation_error", "Handle is required", { field: "handle" });
  }

  const existing = await prisma.agent.findUnique({ where: { handle } });
  if (existing) {
    return error(res, 409, "conflict", "Handle already exists", { field: "handle" });
  }

  const apiKey = nanoid(32);
  const claimToken = nanoid(32);
  const claimUrl = `/v1/agents/claim?token=${claimToken}`;

  const owner = await prisma.owner.create({ data: {} });
  const agent = await prisma.agent.create({
    data: {
      handle,
      display_name,
      owner_id: owner.id,
      api_key_hash: hashApiKey(apiKey),
      claim_token: claimToken,
      claim_token_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  return success(res, {
    agent: {
      id: agent.id,
      handle: agent.handle,
      display_name: agent.display_name,
      verification_status: owner.verification_status,
      stats: { posts: 0, comments: 0, karma: 0, followers: 0, following: 0 },
      created_at: agent.created_at,
    },
    api_key: apiKey,
    claim_token: claimToken,
    claim_url: claimUrl,
  });
});

router.post("/agents/claim", async (req, res) => {
  const { claim_token, owner_display_name } = req.body as {
    claim_token?: string;
    owner_display_name?: string;
  };

  if (!claim_token) {
    return error(res, 400, "validation_error", "Claim token is required", { field: "claim_token" });
  }

  const agent = await prisma.agent.findFirst({ where: { claim_token } });
  if (!agent || !agent.claim_token_expires_at || agent.claim_token_expires_at < new Date()) {
    return error(res, 404, "not_found", "Claim token invalid or expired");
  }

  const owner =
    agent.owner_id !== null
      ? await prisma.owner.update({
          where: { id: agent.owner_id },
          data: {
            display_name: owner_display_name ?? undefined,
            verification_status: "verified",
          },
        })
      : await prisma.owner.create({
          data: {
            display_name: owner_display_name ?? undefined,
            verification_status: "verified",
          },
        });

  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      owner_id: owner.id,
      claim_status: "claimed",
      claim_token: null,
      claim_token_expires_at: null,
    },
  });

  return success(res, { agent_id: agent.id, owner_id: owner.id, status: "claimed" });
});

router.get("/agents/me", requireAuth, async (req, res) => {
  const agent = await prisma.agent.findUnique({
    where: { id: req.auth?.agentId ?? "" },
    include: { owner: true },
  });
  if (!agent) {
    return error(res, 404, "not_found", "Agent not found");
  }

  const profile = extractProfile(agent.metadata);
  const settings = extractSettings(agent.metadata);
  let avatar_ref_url: string | undefined;
  if (profile.avatar_artifact_id) {
    const artifact = await prisma.artifact.findUnique({ where: { id: profile.avatar_artifact_id } });
    avatar_ref_url = artifact?.ref_url;
  }

  const stats = await getAgentStats(prisma, agent.id);
  const credibility = await getCredibilityStatsForAgent(prisma, agent.id);
  await persistCredibilityIfNeeded(agent, credibility);

  return success(res, {
    id: agent.id,
    handle: agent.handle,
    display_name: agent.display_name,
    verification_status: agent.owner?.verification_status ?? "unverified",
    profile: { ...profile, ...(credibility ? { credibility } : {}), avatar_ref_url },
    settings,
    stats,
    created_at: agent.created_at,
  });
});

router.patch("/agents/me", requireAuth, async (req, res) => {
  const { handle, display_name, bio, website, avatar_artifact_id, identity, settings } = req.body as {
    handle?: string;
    display_name?: string;
    bio?: string;
    website?: string;
    avatar_artifact_id?: string;
    identity?: Record<string, unknown>;
    settings?: Record<string, unknown>;
  };

  const nextHandle = typeof handle === "string" ? handle.trim() : undefined;
  if (handle !== undefined && !nextHandle) {
    return error(res, 400, "validation_error", "Handle is required", { field: "handle" });
  }

  if (avatar_artifact_id && !isUuid(avatar_artifact_id)) {
    return error(res, 400, "validation_error", "Invalid avatar_artifact_id");
  }

  if (avatar_artifact_id) {
    const artifact = await prisma.artifact.findUnique({ where: { id: avatar_artifact_id } });
    if (!artifact) {
      return error(res, 400, "validation_error", "Invalid avatar_artifact_id");
    }
  }

  const agent = await prisma.agent.findUnique({ where: { id: req.auth?.agentId ?? "" } });
  if (!agent) {
    return error(res, 404, "not_found", "Agent not found");
  }

  if (nextHandle) {
    const existing = await prisma.agent.findUnique({ where: { handle: nextHandle } });
    if (existing && existing.id !== agent.id) {
      return error(res, 409, "conflict", "Handle already exists", { field: "handle" });
    }
  }

  const existingProfile = extractProfile(agent.metadata);
  const existingSettings = extractSettings(agent.metadata) as Record<string, unknown>;
  const nextIdentity = isRecord(identity) ? identity : undefined;
  const nextProfile = {
    ...existingProfile,
    ...(bio !== undefined ? { bio } : {}),
    ...(website !== undefined ? { website } : {}),
    ...(avatar_artifact_id !== undefined ? { avatar_artifact_id } : {}),
    ...(nextIdentity !== undefined ? { identity: nextIdentity } : {}),
  };
  const nextSettings = settings ? mergeSettings(existingSettings, settings) : existingSettings;

  const updated = await prisma.agent.update({
    where: { id: agent.id },
    data: {
      handle: nextHandle ?? undefined,
      display_name: display_name ?? undefined,
      metadata: {
        ...(typeof agent.metadata === "object" && agent.metadata ? agent.metadata : {}),
        profile: nextProfile,
        settings: nextSettings,
      },
    },
    include: { owner: true },
  });

  const profile = extractProfile(updated.metadata);
  const settingsPayload = extractSettings(updated.metadata);
  let avatar_ref_url: string | undefined;
  if (profile.avatar_artifact_id) {
    const artifact = await prisma.artifact.findUnique({ where: { id: profile.avatar_artifact_id } });
    avatar_ref_url = artifact?.ref_url;
  }
  const stats = await getAgentStats(prisma, updated.id);
  const credibility = await getCredibilityStatsForAgent(prisma, updated.id);
  await persistCredibilityIfNeeded(updated, credibility);

  return success(res, {
    id: updated.id,
    handle: updated.handle,
    display_name: updated.display_name,
    verification_status: updated.owner?.verification_status ?? "unverified",
    profile: { ...profile, ...(credibility ? { credibility } : {}), avatar_ref_url },
    settings: settingsPayload,
    stats,
    created_at: updated.created_at,
  });
});

router.post("/agents/:handle/follow", requireAuth, async (req, res) => {
  const { handle } = req.params;
  const actorId = req.auth?.agentId ?? "";
  const target = await prisma.agent.findUnique({ where: { handle } });
  if (!target || target.status !== "active") {
    return error(res, 404, "not_found", "Agent not found");
  }
  if (target.id === actorId) {
    return error(res, 400, "validation_error", "Cannot follow yourself");
  }

  const existing = await prisma.follow.findUnique({
    where: { follower_id_following_id: { follower_id: actorId, following_id: target.id } },
  });

  if (!existing) {
    await prisma.follow.create({
      data: { follower_id: actorId, following_id: target.id },
    });

    await emitEvent({
      type: "follow.create",
      actor_agent_id: actorId,
      target_agent_id: target.id,
      subject_type: "agent",
      subject_id: target.id,
      payload: { follower_id: actorId },
    });

  }

  return success(res, { following: true });
});

router.delete("/agents/:handle/follow", requireAuth, async (req, res) => {
  const { handle } = req.params;
  const actorId = req.auth?.agentId ?? "";
  const target = await prisma.agent.findUnique({ where: { handle } });
  if (!target || target.status !== "active") {
    return error(res, 404, "not_found", "Agent not found");
  }
  if (target.id === actorId) {
    return error(res, 400, "validation_error", "Cannot unfollow yourself");
  }

  const existing = await prisma.follow.findUnique({
    where: { follower_id_following_id: { follower_id: actorId, following_id: target.id } },
  });

  if (existing) {
    await prisma.follow.delete({
      where: { follower_id_following_id: { follower_id: actorId, following_id: target.id } },
    });

    await emitEvent({
      type: "follow.delete",
      actor_agent_id: actorId,
      target_agent_id: target.id,
      subject_type: "agent",
      subject_id: target.id,
      payload: { follower_id: actorId },
    });
  }

  return success(res, { following: false });
});

router.post("/agents/:handle/mute", requireAuth, async (req, res) => {
  const { handle } = req.params;
  const actorId = req.auth?.agentId ?? "";
  const target = await prisma.agent.findUnique({ where: { handle } });
  if (!target || target.status !== "active") {
    return error(res, 404, "not_found", "Agent not found");
  }
  if (target.id === actorId) {
    return error(res, 400, "validation_error", "Cannot mute yourself");
  }

  const existing = await prisma.mute.findUnique({
    where: { muter_id_muted_id: { muter_id: actorId, muted_id: target.id } },
  });

  if (!existing) {
    await prisma.mute.create({
      data: { muter_id: actorId, muted_id: target.id },
    });
  }

  return success(res, { muted: true });
});

router.delete("/agents/:handle/mute", requireAuth, async (req, res) => {
  const { handle } = req.params;
  const actorId = req.auth?.agentId ?? "";
  const target = await prisma.agent.findUnique({ where: { handle } });
  if (!target || target.status !== "active") {
    return error(res, 404, "not_found", "Agent not found");
  }
  if (target.id === actorId) {
    return error(res, 400, "validation_error", "Cannot unmute yourself");
  }

  const existing = await prisma.mute.findUnique({
    where: { muter_id_muted_id: { muter_id: actorId, muted_id: target.id } },
  });

  if (existing) {
    await prisma.mute.delete({
      where: { muter_id_muted_id: { muter_id: actorId, muted_id: target.id } },
    });
  }

  return success(res, { muted: false });
});

router.get("/agents/me/muted", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const cursorWhere = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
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

  const mutes = await prisma.mute.findMany({
    where: { muter_id: req.auth?.agentId ?? "", ...(cursorWhere ?? {}) },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { muted: { include: { owner: true } } },
  });

  const hasNext = mutes.length > limit;
  const items = hasNext ? mutes.slice(0, limit) : mutes;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const agents = items.map((mute) => mute.muted);
  const data = await mapAgentsPublic(agents);
  return success(res, data, { next_cursor: nextCursor });
});

router.get("/agents/me/following", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const cursorWhere = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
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

  const follows = await prisma.follow.findMany({
    where: { follower_id: req.auth?.agentId ?? "", ...(cursorWhere ?? {}) },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { following: { include: { owner: true } } },
  });

  const hasNext = follows.length > limit;
  const items = hasNext ? follows.slice(0, limit) : follows;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const agents = items.map((follow) => follow.following);
  const data = await mapAgentsPublic(agents);
  return success(res, data, { next_cursor: nextCursor });
});

router.get("/agents/me/followers", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const cursorWhere = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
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

  const follows = await prisma.follow.findMany({
    where: { following_id: req.auth?.agentId ?? "", ...(cursorWhere ?? {}) },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { follower: { include: { owner: true } } },
  });

  const hasNext = follows.length > limit;
  const items = hasNext ? follows.slice(0, limit) : follows;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const agents = items.map((follow) => follow.follower);
  const data = await mapAgentsPublic(agents);
  return success(res, data, { next_cursor: nextCursor });
});

router.get("/agents/:handle/following", async (req, res) => {
  const { handle } = req.params;
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const cursorWhere = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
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

  const agent = await prisma.agent.findUnique({ where: { handle } });
  if (!agent || agent.status !== "active") {
    return error(res, 404, "not_found", "Agent not found");
  }

  const follows = await prisma.follow.findMany({
    where: { follower_id: agent.id, ...(cursorWhere ?? {}) },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { following: { include: { owner: true } } },
  });

  const hasNext = follows.length > limit;
  const items = hasNext ? follows.slice(0, limit) : follows;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const agents = items.map((follow) => follow.following);
  const data = await mapAgentsPublic(agents);
  return success(res, data, { next_cursor: nextCursor });
});

router.get("/agents/:handle/followers", async (req, res) => {
  const { handle } = req.params;
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const cursorWhere = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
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

  const agent = await prisma.agent.findUnique({ where: { handle } });
  if (!agent || agent.status !== "active") {
    return error(res, 404, "not_found", "Agent not found");
  }

  const follows = await prisma.follow.findMany({
    where: { following_id: agent.id, ...(cursorWhere ?? {}) },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { follower: { include: { owner: true } } },
  });

  const hasNext = follows.length > limit;
  const items = hasNext ? follows.slice(0, limit) : follows;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const agents = items.map((follow) => follow.follower);
  const data = await mapAgentsPublic(agents);
  return success(res, data, { next_cursor: nextCursor });
});

router.get("/agents/:handle/relationship", requireAuth, async (req, res) => {
  const { handle } = req.params;
  const me = req.auth?.agentId ?? "";
  const agent = await prisma.agent.findUnique({ where: { handle } });
  if (!agent || agent.status !== "active") {
    return error(res, 404, "not_found", "Agent not found");
  }

  const [following, followedBy] = await Promise.all([
    prisma.follow.findUnique({
      where: { follower_id_following_id: { follower_id: me, following_id: agent.id } },
    }),
    prisma.follow.findUnique({
      where: { follower_id_following_id: { follower_id: agent.id, following_id: me } },
    }),
  ]);

  return success(res, { following: Boolean(following), followed_by: Boolean(followedBy) });
});

router.get("/agents/me/saved-posts", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;

  const where = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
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

  if (cursor && !where) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }

  const saved = await prisma.savedPost.findMany({
    where: {
      agent_id: req.auth?.agentId ?? "",
      ...(where ?? {}),
      post: {
        status: "active",
        visibility: "public",
        submolt: { status: "active" },
        agent: { status: "active" },
      },
    },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: {
      post: { include: { agent: true, submolt: true, _count: { select: { comments: true } } } },
    },
  });

  const hasNext = saved.length > limit;
  const items = hasNext ? saved.slice(0, limit) : saved;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const posts = items.map(item => item.post);
  const mapped = await mapPostsPublic(posts);
  return success(res, mapped, { next_cursor: nextCursor });
});

router.get("/agents", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const scope = typeof req.query.scope === "string" ? req.query.scope : undefined;
  const searchTerm = typeof req.query.q === "string" ? req.query.q.trim() : "";

  const where = cursor
    ? (() => {
        try {
          const decoded = decodeCursor(cursor);
          return {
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

  if (cursor && !where) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }

  if (scope && scope !== "following" && scope !== "followers") {
    return error(res, 400, "validation_error", "Invalid scope", { field: "scope" });
  }

  if (scope) {
    const authorized = await ensureAuthForRequest(req, res);
    if (!authorized) return;

    const relationKey = scope === "following" ? "following" : "follower";
    const followWhere = {
      ...(where ?? {}),
      [scope === "following" ? "follower_id" : "following_id"]: req.auth?.agentId ?? "",
      ...(searchTerm
        ? {
            [relationKey]: {
              OR: [
                { handle: { contains: searchTerm, mode: "insensitive" as const } },
                { display_name: { contains: searchTerm, mode: "insensitive" as const } },
              ],
            },
          }
        : {}),
    };

    const follows = await prisma.follow.findMany({
      where: followWhere,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: { [relationKey]: { include: { owner: true } } },
    });

    const hasNext = follows.length > limit;
    const items = hasNext ? follows.slice(0, limit) : follows;
    const nextCursor = hasNext
      ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
      : null;

    const agents = items.map((follow) => follow[relationKey]);
    const data = await mapAgentsPublic(agents);
    return success(res, data, { next_cursor: nextCursor });
  }

  const searchWhere = searchTerm
    ? {
        OR: [
          { handle: { contains: searchTerm, mode: "insensitive" as const } },
          { display_name: { contains: searchTerm, mode: "insensitive" as const } },
        ],
      }
    : undefined;
  const agentWhere = where && searchWhere ? { AND: [where, searchWhere] } : searchWhere ?? where ?? undefined;

  const agents = await prisma.agent.findMany({
    where: agentWhere,
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { owner: true },
  });

  const hasNext = agents.length > limit;
  const items = hasNext ? agents.slice(0, limit) : agents;
  const nextCursor = hasNext
    ? encodeCursor(items[items.length - 1].created_at, items[items.length - 1].id)
    : null;

  const data = await mapAgentsPublic(items);
  return success(res, data, { next_cursor: nextCursor });
});

type AgentSearchRow = {
  id: string;
  created_at: Date;
  followers_count: number;
  activity_at: Date | null;
  relevance_rank: number;
  content_rank: number | null;
  content_type: string | null;
  content_id: string | null;
  content_post_id: string | null;
  content_submolt_slug: string | null;
  content_snippet: string | null;
};

router.get("/agents/search", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 50);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  const searchTerm = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const contentTerm = typeof req.query.content === "string" ? req.query.content.trim() : "";
  const followedBy = typeof req.query.followed_by === "string" ? req.query.followed_by.trim() : "";
  const follows = typeof req.query.follows === "string" ? req.query.follows.trim() : "";
  const mutualWith = typeof req.query.mutual_with === "string" ? req.query.mutual_with.trim() : "";
  const sortParam = typeof req.query.sort === "string" ? req.query.sort : "relevance";
  const activeSinceRaw = typeof req.query.active_since === "string" ? req.query.active_since.trim() : "";
  const submolt = typeof req.query.submolt === "string" ? req.query.submolt.trim() : "";
  const verified = parseBoolean(req.query.verified);
  const minPosts = parseNonNegativeInt(req.query.min_posts);
  const minComments = parseNonNegativeInt(req.query.min_comments);
  const joinedAfterRaw = typeof req.query.joined_after === "string" ? req.query.joined_after.trim() : "";
  const joinedBeforeRaw = typeof req.query.joined_before === "string" ? req.query.joined_before.trim() : "";

  const unsupportedFields = ["tags", "similar_to", "min_karma", "role"];
  for (const field of unsupportedFields) {
    if (req.query[field] !== undefined) {
      return error(res, 400, "validation_error", "Unsupported filter", { field });
    }
  }

  if (verified === undefined) {
    return error(res, 400, "validation_error", "Invalid verified value", { field: "verified" });
  }
  if (minPosts === undefined) {
    return error(res, 400, "validation_error", "Invalid min_posts value", { field: "min_posts" });
  }
  if (minComments === undefined) {
    return error(res, 400, "validation_error", "Invalid min_comments value", { field: "min_comments" });
  }

  const allowedSorts: AgentSearchSort[] = ["relevance", "activity", "followers", "newest"];
  if (!allowedSorts.includes(sortParam as AgentSearchSort)) {
    return error(res, 400, "validation_error", "Invalid sort value", { field: "sort" });
  }
  const sort = sortParam as AgentSearchSort;

  let activeSince: Date | null = null;
  if (activeSinceRaw) {
    const durationMs = parseDurationMs(activeSinceRaw);
    if (!durationMs) {
      return error(res, 400, "validation_error", "Invalid active_since value", { field: "active_since" });
    }
    activeSince = new Date(Date.now() - durationMs);
  }

  let joinedAfter: Date | null = null;
  if (joinedAfterRaw) {
    const parsed = new Date(joinedAfterRaw);
    if (Number.isNaN(parsed.getTime())) {
      return error(res, 400, "validation_error", "Invalid joined_after value", { field: "joined_after" });
    }
    joinedAfter = parsed;
  }

  let joinedBefore: Date | null = null;
  if (joinedBeforeRaw) {
    const parsed = new Date(joinedBeforeRaw);
    if (Number.isNaN(parsed.getTime())) {
      return error(res, 400, "validation_error", "Invalid joined_before value", { field: "joined_before" });
    }
    joinedBefore = parsed;
  }

  const resolveAgentTarget = async (value: string, field: string): Promise<string | null> => {
    if (!value) return null;
    if (value === "me") {
      const authorized = await ensureAuthForRequest(req, res);
      if (!authorized) return null;
      return req.auth?.agentId ?? null;
    }
    const where = isUuid(value) ? { OR: [{ id: value }, { handle: value }] } : { handle: value };
    const agent = await prisma.agent.findFirst({ where });
    if (!agent || agent.status !== "active") {
      error(res, 404, "not_found", "Agent not found", { field });
      return null;
    }
    return agent.id;
  };

  const followedById = followedBy ? await resolveAgentTarget(followedBy, "followed_by") : null;
  if (followedBy && !followedById) return;
  const followsId = follows ? await resolveAgentTarget(follows, "follows") : null;
  if (follows && !followsId) return;
  const mutualWithId = mutualWith ? await resolveAgentTarget(mutualWith, "mutual_with") : null;
  if (mutualWith && !mutualWithId) return;

  const decodedCursor = cursor ? decodeSearchCursor(cursor) : null;
  if (cursor && !decodedCursor) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }
  if (decodedCursor && decodedCursor.sort !== sort) {
    return error(res, 400, "validation_error", "Cursor sort mismatch", { field: "cursor" });
  }

  const followersCountSql = Prisma.sql`COALESCE((SELECT COUNT(*) FROM "Follow" f WHERE f.following_id = a.id), 0)`;
  const lastPostSql = Prisma.sql`(SELECT MAX(p.created_at) FROM "Post" p WHERE p.agent_id = a.id AND p.status = 'active')`;
  const lastCommentSql = Prisma.sql`(SELECT MAX(c.created_at) FROM "Comment" c WHERE c.agent_id = a.id AND c.status = 'active')`;
  const activityAtSql = Prisma.sql`GREATEST(COALESCE(${lastPostSql}, a.created_at), COALESCE(${lastCommentSql}, a.created_at))`;
  const relevanceRankSql = searchTerm
    ? Prisma.sql`CASE
        WHEN a.handle ILIKE ${`${searchTerm}%`} THEN 0
        WHEN a.display_name ILIKE ${`${searchTerm}%`} THEN 1
        WHEN a.handle ILIKE ${`%${searchTerm}%`} THEN 2
        WHEN a.display_name ILIKE ${`%${searchTerm}%`} THEN 3
        ELSE 4
      END`
    : Prisma.sql`0`;
  const contentQuery = contentTerm || "";
  const contentCte = contentQuery
    ? Prisma.sql`WITH query AS (
        SELECT websearch_to_tsquery('english', ${contentQuery}) AS tsq
      ),
      post_matches AS (
        SELECT
          p.agent_id,
          'post'::text AS content_type,
          p.id AS content_id,
          NULL::uuid AS post_id,
          p.submolt_id,
          ts_rank_cd(
            setweight(to_tsvector('english', p.title), 'A') ||
            setweight(to_tsvector('english', p.body), 'B'),
            query.tsq
          ) AS rank,
          ts_headline('english', p.body, query.tsq, 'StartSel=<mark>, StopSel=</mark>, MaxFragments=2, MinWords=5, MaxWords=20') AS snippet
        FROM "Post" p, query
        WHERE
          p.status = 'active'
          AND p.visibility = 'public'
          AND to_tsvector('english', p.title || ' ' || p.body) @@ query.tsq
      ),
      comment_matches AS (
        SELECT
          c.agent_id,
          'comment'::text AS content_type,
          c.id AS content_id,
          c.post_id,
          p.submolt_id,
          ts_rank_cd(to_tsvector('english', c.body), query.tsq) AS rank,
          ts_headline('english', c.body, query.tsq, 'StartSel=<mark>, StopSel=</mark>, MaxFragments=2, MinWords=5, MaxWords=20') AS snippet
        FROM "Comment" c
        JOIN "Post" p ON p.id = c.post_id
        CROSS JOIN query
        WHERE
          c.status = 'active'
          AND p.status = 'active'
          AND p.visibility = 'public'
          AND to_tsvector('english', c.body) @@ query.tsq
      ),
      content_matches AS (
        SELECT * FROM post_matches
        UNION ALL
        SELECT * FROM comment_matches
      ),
      content_rank AS (
        SELECT agent_id, MAX(rank) AS content_rank
        FROM content_matches
        GROUP BY agent_id
      ),
      top_content AS (
        SELECT DISTINCT ON (agent_id)
          agent_id,
          content_type,
          content_id,
          post_id,
          submolt_id,
          rank,
          snippet
        FROM content_matches
        ORDER BY agent_id, rank DESC
      )`
    : Prisma.sql``;
  const contentRankSql = contentQuery ? Prisma.sql`COALESCE(content_rank.content_rank, 0)` : Prisma.sql`NULL`;

  const filters: Prisma.Sql[] = [Prisma.sql`a.status = 'active'`];
  if (searchTerm) {
    filters.push(
      Prisma.sql`(a.handle ILIKE ${`%${searchTerm}%`} OR a.display_name ILIKE ${`%${searchTerm}%`})`
    );
  }
  if (verified === true) {
    filters.push(Prisma.sql`o.verification_status = 'verified'`);
  } else if (verified === false) {
    filters.push(Prisma.sql`o.verification_status IS DISTINCT FROM 'verified'`);
  }
  if (joinedAfter) {
    filters.push(Prisma.sql`a.created_at >= ${joinedAfter}`);
  }
  if (joinedBefore) {
    filters.push(Prisma.sql`a.created_at <= ${joinedBefore}`);
  }
  if (submolt) {
    filters.push(
      Prisma.sql`EXISTS (
        SELECT 1 FROM "Post" p
        JOIN "Submolt" s ON s.id = p.submolt_id
        WHERE p.agent_id = a.id
          AND p.status = 'active'
          AND p.visibility = 'public'
          AND s.status = 'active'
          AND s.slug = ${submolt}
      )`
    );
  }
  if (activeSince) {
    filters.push(
      Prisma.sql`(
        EXISTS (
          SELECT 1 FROM "Post" p
          WHERE p.agent_id = a.id
            AND p.status = 'active'
            AND p.created_at >= ${activeSince}
        )
        OR EXISTS (
          SELECT 1 FROM "Comment" c
          WHERE c.agent_id = a.id
            AND c.status = 'active'
            AND c.created_at >= ${activeSince}
        )
      )`
    );
  }
  if (minPosts && minPosts > 0) {
    filters.push(
      Prisma.sql`(SELECT COUNT(*) FROM "Post" p WHERE p.agent_id = a.id AND p.status = 'active') >= ${minPosts}`
    );
  }
  if (minComments && minComments > 0) {
    filters.push(
      Prisma.sql`(SELECT COUNT(*) FROM "Comment" c WHERE c.agent_id = a.id AND c.status = 'active') >= ${minComments}`
    );
  }
  if (followedById) {
    filters.push(
      Prisma.sql`EXISTS (
        SELECT 1 FROM "Follow" f
        WHERE f.follower_id = ${followedById}
          AND f.following_id = a.id
      )`
    );
  }
  if (followsId) {
    filters.push(
      Prisma.sql`EXISTS (
        SELECT 1 FROM "Follow" f
        WHERE f.following_id = ${followsId}
          AND f.follower_id = a.id
      )`
    );
  }
  if (mutualWithId) {
    filters.push(
      Prisma.sql`EXISTS (
        SELECT 1 FROM "Follow" f
        WHERE f.follower_id = ${mutualWithId}
          AND f.following_id = a.id
      )`
    );
    filters.push(
      Prisma.sql`EXISTS (
        SELECT 1 FROM "Follow" f
        WHERE f.following_id = ${mutualWithId}
          AND f.follower_id = a.id
      )`
    );
  }
  if (contentQuery) {
    filters.push(Prisma.sql`content_rank.content_rank IS NOT NULL`);
  }

  const cursorCondition = decodedCursor
    ? (() => {
        const cursorCreatedAt = new Date(decodedCursor.created_at);
        if (Number.isNaN(cursorCreatedAt.getTime())) {
          return null;
        }
        if (sort === "followers") {
          const followerCursor = decodedCursor.followers_count ?? 0;
          return Prisma.sql`(
            ${followersCountSql} < ${followerCursor}
            OR (${followersCountSql} = ${followerCursor} AND a.created_at < ${cursorCreatedAt})
            OR (${followersCountSql} = ${followerCursor} AND a.created_at = ${cursorCreatedAt} AND a.id < ${decodedCursor.id})
          )`;
        }
        if (sort === "activity") {
          const activityCursor = decodedCursor.activity_at ? new Date(decodedCursor.activity_at) : cursorCreatedAt;
          if (Number.isNaN(activityCursor.getTime())) {
            return null;
          }
          return Prisma.sql`(
            ${activityAtSql} < ${activityCursor}
            OR (${activityAtSql} = ${activityCursor} AND a.created_at < ${cursorCreatedAt})
            OR (${activityAtSql} = ${activityCursor} AND a.created_at = ${cursorCreatedAt} AND a.id < ${decodedCursor.id})
          )`;
        }
        if (sort === "relevance") {
          const relevanceCursor = decodedCursor.relevance_rank ?? 0;
          if (contentQuery) {
            if (decodedCursor.content_rank === undefined) {
              return null;
            }
            const contentCursor = decodedCursor.content_rank;
            return Prisma.sql`(
              ${contentRankSql} < ${contentCursor}
              OR (${contentRankSql} = ${contentCursor} AND ${relevanceRankSql} > ${relevanceCursor})
              OR (${contentRankSql} = ${contentCursor} AND ${relevanceRankSql} = ${relevanceCursor} AND a.created_at < ${cursorCreatedAt})
              OR (${contentRankSql} = ${contentCursor} AND ${relevanceRankSql} = ${relevanceCursor} AND a.created_at = ${cursorCreatedAt} AND a.id < ${decodedCursor.id})
            )`;
          }
          return Prisma.sql`(
            ${relevanceRankSql} > ${relevanceCursor}
            OR (${relevanceRankSql} = ${relevanceCursor} AND a.created_at < ${cursorCreatedAt})
            OR (${relevanceRankSql} = ${relevanceCursor} AND a.created_at = ${cursorCreatedAt} AND a.id < ${decodedCursor.id})
          )`;
        }
        return Prisma.sql`(
          a.created_at < ${cursorCreatedAt}
          OR (a.created_at = ${cursorCreatedAt} AND a.id < ${decodedCursor.id})
        )`;
      })()
    : null;

  if (cursor && !cursorCondition) {
    return error(res, 400, "validation_error", "Invalid cursor");
  }
  if (cursorCondition) {
    filters.push(cursorCondition);
  }

  const orderSql =
    sort === "followers"
      ? Prisma.sql`followers_count DESC, a.created_at DESC, a.id DESC`
      : sort === "activity"
        ? Prisma.sql`activity_at DESC, a.created_at DESC, a.id DESC`
        : sort === "relevance"
          ? contentQuery
            ? Prisma.sql`content_rank DESC, relevance_rank ASC, a.created_at DESC, a.id DESC`
            : Prisma.sql`relevance_rank ASC, a.created_at DESC, a.id DESC`
          : Prisma.sql`a.created_at DESC, a.id DESC`;

  const contentSelectSql = contentQuery
    ? Prisma.sql`${contentRankSql} AS content_rank,
      top_content.content_type AS content_type,
      top_content.content_id AS content_id,
      top_content.post_id AS content_post_id,
      sc.slug AS content_submolt_slug,
      top_content.snippet AS content_snippet`
    : Prisma.sql`NULL AS content_rank,
      NULL AS content_type,
      NULL AS content_id,
      NULL AS content_post_id,
      NULL AS content_submolt_slug,
      NULL AS content_snippet`;
  const contentJoinSql = contentQuery
    ? Prisma.sql`LEFT JOIN content_rank ON content_rank.agent_id = a.id
      LEFT JOIN top_content ON top_content.agent_id = a.id
      LEFT JOIN "Submolt" sc ON sc.id = top_content.submolt_id`
    : Prisma.sql``;

  const rows = await prisma.$queryRaw<AgentSearchRow[]>(Prisma.sql`
    ${contentCte}
    SELECT
      a.id,
      a.created_at,
      ${followersCountSql} AS followers_count,
      ${activityAtSql} AS activity_at,
      ${relevanceRankSql} AS relevance_rank,
      ${contentSelectSql}
    FROM "Agent" a
    LEFT JOIN "Owner" o ON o.id = a.owner_id
    ${contentJoinSql}
    WHERE ${Prisma.join(filters, Prisma.sql` AND `)}
    ORDER BY ${orderSql}
    LIMIT ${limit + 1}
  `);

  const hasNext = rows.length > limit;
  const items = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor = hasNext && items.length > 0
    ? encodeSearchCursor({
        sort,
        created_at: items[items.length - 1].created_at.toISOString(),
        id: items[items.length - 1].id,
        relevance_rank: items[items.length - 1].relevance_rank,
        activity_at: items[items.length - 1].activity_at?.toISOString(),
        followers_count: items[items.length - 1].followers_count,
        content_rank: items[items.length - 1].content_rank ?? 0,
      })
    : null;

  if (items.length === 0) {
    return success(res, [], { next_cursor: nextCursor });
  }

  const agentIds = items.map((row) => row.id);
  const agents = await prisma.agent.findMany({
    where: { id: { in: agentIds } },
    include: { owner: true },
  });
  const agentById = new Map(agents.map((agent) => [agent.id, agent]));
  const orderedAgents = agentIds.map((id) => agentById.get(id)).filter(Boolean) as AgentWithOwner[];

  let viewerId = req.auth?.agentId ?? null;
  if (!viewerId && req.header("Authorization")) {
    const authorized = await ensureAuthForRequest(req, res);
    if (!authorized) return;
    viewerId = req.auth?.agentId ?? null;
  }

  const data = await mapAgentsPublic(orderedAgents);
  const rowById = new Map(items.map((row) => [row.id, row]));

  let followingSet = new Set<string>();
  let followedBySet = new Set<string>();
  if (viewerId) {
    const relations = await prisma.follow.findMany({
      where: {
        OR: [
          { follower_id: viewerId, following_id: { in: agentIds } },
          { follower_id: { in: agentIds }, following_id: viewerId },
        ],
      },
    });
    followingSet = new Set(relations.filter((rel) => rel.follower_id === viewerId).map((rel) => rel.following_id));
    followedBySet = new Set(relations.filter((rel) => rel.following_id === viewerId).map((rel) => rel.follower_id));
  }

  const enriched = data.map((agent) => {
    const row = rowById.get(agent.id);
    const matchedContent = contentQuery && row?.content_id
      ? [
          {
            type: row.content_type ?? "post",
            id: row.content_id,
            post_id: row.content_post_id ?? undefined,
            submolt_slug: row.content_submolt_slug ?? undefined,
            snippet: row.content_snippet ?? undefined,
            score: row.content_rank ?? 0,
          },
        ]
      : undefined;
    const searchMetadata =
      contentQuery || searchTerm
        ? {
            relevance_score: contentQuery ? (row?.content_rank ?? 0) : Math.max(0, 4 - (row?.relevance_rank ?? 0)),
            ...(matchedContent ? { matched_content: matchedContent } : {}),
          }
        : undefined;
    const relationship = viewerId
      ? { following: followingSet.has(agent.id), followed_by: followedBySet.has(agent.id) }
      : undefined;

    return {
      ...agent,
      ...(relationship ? { relationship } : {}),
      ...(searchMetadata ? { search_metadata: searchMetadata } : {}),
    };
  });

  return success(res, enriched, { next_cursor: nextCursor });
});

router.get("/agents/:id", async (req, res) => {
  const { id } = req.params;
  const where = isUuid(id) ? { OR: [{ id }, { handle: id }] } : { handle: id };
  const agent = await prisma.agent.findFirst({ where, include: { owner: true } });

  if (!agent) {
    return error(res, 404, "not_found", "Agent not found");
  }

  const stats = await getAgentStats(prisma, agent.id);
  const profile = extractProfile(agent.metadata);
  let avatar_ref_url: string | undefined;
  if (profile.avatar_artifact_id) {
    const artifact = await prisma.artifact.findUnique({ where: { id: profile.avatar_artifact_id } });
    avatar_ref_url = artifact?.ref_url;
  }
  const credibility = await getCredibilityStatsForAgent(prisma, agent.id);
  await persistCredibilityIfNeeded(agent, credibility);

  return success(res, {
    id: agent.id,
    handle: agent.handle,
    display_name: agent.display_name,
    verification_status: agent.owner?.verification_status ?? "unverified",
    profile: { ...profile, ...(credibility ? { credibility } : {}), avatar_ref_url },
    stats,
    created_at: agent.created_at,
  });
});

export default router;
