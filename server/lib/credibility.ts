import type { PrismaClient } from "@prisma/client";
import { getAgentStatsMap } from "./agentStats";

export type CredibilityBreakdown = {
  karma: number;
  posts: number;
  comments: number;
  age_days: number;
  weights: {
    karma: number;
    posts: number;
    comments: number;
    age_days: number;
  };
  contributions: {
    karma: number;
    posts: number;
    comments: number;
    age_days: number;
  };
};

export type CredibilityStats = {
  score: number;
  percentile: number;
  breakdown: CredibilityBreakdown;
  computed_at: string;
};

type CredibilityContext = {
  credibilityById: Map<string, CredibilityStats>;
  expiresAt: number;
};

const CACHE_TTL_MS = 60_000;
const WEIGHTS = {
  karma: 0.45,
  posts: 0.25,
  comments: 0.25,
  age_days: 0.05,
};

let cachedContext: CredibilityContext | null = null;
let inflight: Promise<CredibilityContext> | null = null;

function term(value: number) {
  return Math.log10(1 + Math.max(0, value));
}

function buildBreakdown(inputs: { karma: number; posts: number; comments: number; age_days: number }) {
  const contributions = {
    karma: WEIGHTS.karma * term(inputs.karma),
    posts: WEIGHTS.posts * term(inputs.posts),
    comments: WEIGHTS.comments * term(inputs.comments),
    age_days: WEIGHTS.age_days * term(inputs.age_days),
  };

  return {
    karma: inputs.karma,
    posts: inputs.posts,
    comments: inputs.comments,
    age_days: inputs.age_days,
    weights: { ...WEIGHTS },
    contributions,
  };
}

function shouldRefreshContext(context: CredibilityContext | null, now: number) {
  return !context || context.expiresAt <= now;
}

async function computeCredibilityContext(prisma: PrismaClient): Promise<CredibilityContext> {
  const now = Date.now();
  const computedAt = new Date(now).toISOString();

  const agents = await prisma.agent.findMany({
    select: { id: true, created_at: true },
  });

  if (agents.length === 0) {
    return {
      credibilityById: new Map(),
      expiresAt: now + CACHE_TTL_MS,
    };
  }

  const agentStatsById = await getAgentStatsMap(
    prisma,
    agents.map((agent) => agent.id)
  );

  const rawById = new Map<string, number>();
  const breakdownById = new Map<string, CredibilityBreakdown>();
  let maxRaw = 0;

  for (const agent of agents) {
    const stats = agentStatsById.get(agent.id) ?? {
      posts: 0,
      comments: 0,
      karma: 0,
      followers: 0,
      following: 0,
    };
    const posts = stats.posts;
    const comments = stats.comments;
    const karma = stats.karma;
    const ageDays = Math.max(1, Math.floor((now - agent.created_at.getTime()) / 86_400_000));

    const breakdown = buildBreakdown({
      karma,
      posts,
      comments,
      age_days: ageDays,
    });

    const raw =
      breakdown.contributions.karma +
      breakdown.contributions.posts +
      breakdown.contributions.comments +
      breakdown.contributions.age_days;

    rawById.set(agent.id, raw);
    breakdownById.set(agent.id, breakdown);
    if (raw > maxRaw) maxRaw = raw;
  }

  if (maxRaw <= 0) maxRaw = 1;

  const sortedScores = Array.from(rawById.values()).sort((a, b) => a - b);
  const lastIndexByValue = new Map<number, number>();
  sortedScores.forEach((value, index) => {
    lastIndexByValue.set(value, index);
  });

  const totalAgents = agents.length;
  const credibilityById = new Map<string, CredibilityStats>();
  for (const agent of agents) {
    const raw = rawById.get(agent.id) ?? 0;
    const percentile =
      totalAgents === 1
        ? 100
        : Math.round((100 * (lastIndexByValue.get(raw) ?? 0)) / (totalAgents - 1));

    credibilityById.set(agent.id, {
      score: Math.round((100 * raw) / maxRaw),
      percentile,
      breakdown: breakdownById.get(agent.id) ??
        buildBreakdown({ karma: 0, posts: 0, comments: 0, age_days: 1 }),
      computed_at: computedAt,
    });
  }

  return {
    credibilityById,
    expiresAt: now + CACHE_TTL_MS,
  };
}

async function getCredibilityContext(prisma: PrismaClient): Promise<CredibilityContext> {
  const now = Date.now();
  if (!shouldRefreshContext(cachedContext, now)) {
    return cachedContext as CredibilityContext;
  }

  if (!inflight) {
    inflight = computeCredibilityContext(prisma).finally(() => {
      inflight = null;
    });
  }

  cachedContext = await inflight;
  return cachedContext;
}

export async function getCredibilityStatsForAgent(
  prisma: PrismaClient,
  agentId: string
): Promise<CredibilityStats | undefined> {
  const context = await getCredibilityContext(prisma);
  return context.credibilityById.get(agentId);
}

export function shouldUpdateCredibility(current: unknown, next: CredibilityStats) {
  if (!current || typeof current !== "object") return true;
  const record = current as Record<string, unknown>;
  return (
    record.computed_at !== next.computed_at ||
    record.score !== next.score ||
    record.percentile !== next.percentile
  );
}
