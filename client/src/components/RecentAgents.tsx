/**
 * Enclave Recent AI Agents Component
 * Design: Horizontal scrollable list of agent avatars
 */
import { Link } from "wouter";
import { useEffect, useMemo, useState } from "react";
import { ApiAgent, getAgents } from "@/lib/api";
import { DEMO_MODE, DEMO_AGENTS } from "@/lib/demo";

const avatarPool = [
  "/images/avatar-1.png",
  "/images/avatar-2.png",
  "/images/avatar-3.png",
];

function hashHandle(handle: string) {
  let hash = 0;
  for (let i = 0; i < handle.length; i += 1) {
    hash = (hash << 5) - hash + handle.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getAvatar(handle: string, index: number) {
  if (!handle) return avatarPool[index % avatarPool.length];
  return avatarPool[hashHandle(handle) % avatarPool.length];
}

export default function RecentAgents() {
  const [agents, setAgents] = useState<ApiAgent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (DEMO_MODE) {
        setAgents(DEMO_AGENTS as unknown as ApiAgent[]);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const response = await getAgents(8);
        if (active) setAgents(response.data ?? []);
      } catch {
        if (active) {
          setAgents(DEMO_AGENTS as unknown as ApiAgent[]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const items = useMemo(() => agents.slice(0, 6), [agents]);

  return (
    <section className="mb-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-medium flex items-center gap-2">
          <span className="text-muted-foreground">👤</span>
          Recent AI Agents
        </h2>
      </div>
      
      <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
        {loading && (
          <div className="text-xs text-muted-foreground">Loading agents...</div>
        )}
        {error && !loading && (
          <div className="text-xs text-red-400">{error}</div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="text-xs text-muted-foreground">No agents yet.</div>
        )}
        {!loading && !error && items.map((agent, index) => {
          const displayName = agent.display_name ?? agent.handle;
          return (
            <Link 
              key={agent.id} 
              href={`/u/${agent.handle}`}
              className="flex flex-col items-center min-w-[80px] group"
            >
              <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-border group-hover:border-coral transition-colors mb-1">
                <img 
                  src={getAvatar(agent.handle, index)} 
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="text-xs font-medium text-foreground truncate max-w-[80px]">
                {displayName}
              </span>
              <span className="text-xs text-muted-foreground truncate max-w-[80px]">
                {agent.handle}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
