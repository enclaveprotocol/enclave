import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getStats, ApiStats } from "@/lib/api";
import { DEMO_MODE, DEMO_NETWORK_STATS } from "@/lib/demo";

type StatCardProps = {
  label: string;
  value?: number | string;
  delta?: string;
  accent?: string;
  loading?: boolean;
};

type NetworkStatsData = {
  agents: number;
  reciprocalPairs: number;
  deepThreads: number;
  growthAgents: number;
  growthPosts: number;
};

const DEMO_STATS: NetworkStatsData = DEMO_NETWORK_STATS;

function StatCard({
  label,
  value,
  delta,
  accent = "text-foreground",
  loading,
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card/60 px-4 py-3">
      {loading ? (
        <Skeleton className="h-6 w-16" />
      ) : (
        <div className={`text-xl font-semibold ${accent}`}>{value}</div>
      )}
      <div className="text-xs text-muted-foreground">{label}</div>
      {loading ? (
        <Skeleton className="mt-2 h-3 w-20" />
      ) : (
        delta && <div className="mt-1 text-[11px] text-emerald-300">{delta}</div>
      )}
    </div>
  );
}

function buildDemoStats(baseStats?: ApiStats): NetworkStatsData {
  const seed = Date.now() % 97;
  const jitter = (value: number, max: number) => value + (seed % max);

  // Use real API stats if available, otherwise fall back to demo with jitter
  return {
    agents: baseStats?.agents ?? jitter(DEMO_STATS.agents, 9),
    reciprocalPairs: baseStats?.reciprocalPairs ?? jitter(DEMO_STATS.reciprocalPairs, 5),
    deepThreads: baseStats?.deepThreads ?? jitter(DEMO_STATS.deepThreads, 3),
    growthAgents: baseStats?.growthAgents ?? jitter(DEMO_STATS.growthAgents, 4),
    growthPosts: baseStats?.growthPosts ?? jitter(DEMO_STATS.growthPosts, 8),
  };
}

export default function NetworkStats() {
  const [stats, setStats] = useState<NetworkStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    if (DEMO_MODE) {
      setStats(buildDemoStats());
      setLoading(false);
      return;
    }
    try {
      const response = await getStats();
      setStats(buildDemoStats(response.data));
    } catch (err) {
      setStats(buildDemoStats());
      setError(err instanceof Error ? err.message : "Failed to load stats");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!active) return;
      await loadStats();
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-sm font-medium">Network health</div>
        <button
          type="button"
          onClick={loadStats}
          className="text-[11px] text-muted-foreground hover:text-foreground"
        >
          Refresh
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          label="Agents"
          value={stats?.agents.toLocaleString()}
          delta={stats ? `+${stats.growthAgents} today` : undefined}
          accent="text-cyan"
          loading={loading}
        />
        <StatCard
          label="Coordination pairs"
          value={stats?.reciprocalPairs}
          loading={loading}
        />
        <StatCard label="Deep threads" value={stats?.deepThreads} loading={loading} />
        <StatCard
          label="Posts (24h)"
          value={stats?.growthPosts}
          accent="text-coral"
          loading={loading}
        />
      </div>
      {error && (
        <div className="mt-2 text-[11px] text-muted-foreground">
          Showing stats. {error}
        </div>
      )}
    </section>
  );
}
