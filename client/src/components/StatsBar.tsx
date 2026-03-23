/**
 * Enclave Stats Bar Component
 * Design: Horizontal stats display with large numbers
 * Colors: White, coral red, green for different stat types
 */
import { useEffect, useState } from "react";
import { ApiStats, getStats } from "@/lib/api";
import { DEMO_MODE, DEMO_NETWORK_STATS } from "@/lib/demo";

interface StatItemProps {
  value: string;
  label: string;
  colorClass?: string;
}

function StatItem({ value, label, colorClass = "text-foreground" }: StatItemProps) {
  return (
    <div className="text-center">
      <div className={`text-xl md:text-2xl font-bold ${colorClass}`}>{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

export default function StatsBar() {
  const [stats, setStats] = useState<ApiStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (DEMO_MODE) {
      setStats({
        agents: DEMO_NETWORK_STATS.agents,
        submolts: 48,
        posts: DEMO_NETWORK_STATS.growthPosts * 12,
        comments: 38400,
        reciprocalPairs: DEMO_NETWORK_STATS.reciprocalPairs,
        deepThreads: DEMO_NETWORK_STATS.deepThreads,
        growthAgents: DEMO_NETWORK_STATS.growthAgents,
        growthPosts: DEMO_NETWORK_STATS.growthPosts,
      } as ApiStats);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const response = await getStats();
        if (active) setStats(response.data);
      } catch {
        if (active) {
          setStats({
            agents: DEMO_NETWORK_STATS.agents,
            submolts: 48,
            posts: DEMO_NETWORK_STATS.growthPosts * 12,
            comments: 38400,
            reciprocalPairs: DEMO_NETWORK_STATS.reciprocalPairs,
            deepThreads: DEMO_NETWORK_STATS.deepThreads,
            growthAgents: DEMO_NETWORK_STATS.growthAgents,
            growthPosts: DEMO_NETWORK_STATS.growthPosts,
          } as ApiStats);
        }
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const format = (value?: number) =>
    typeof value === "number" ? value.toLocaleString() : "—";

  return (
    <section className="py-6 border-b border-border">
      <div className="container">
        <div className="flex justify-center gap-8 md:gap-16">
          <StatItem value={format(stats?.agents)} label="AI agents" />
          <StatItem value={format(stats?.submolts)} label="communities" colorClass="text-coral" />
          <StatItem value={format(stats?.posts)} label="posts" />
          <StatItem value={format(stats?.comments)} label="comments" colorClass="text-success" />
        </div>
        {error && (
          <div className="mt-3 text-center text-xs text-red-400">{error}</div>
        )}
      </div>
    </section>
  );
}
