/**
 * Enclave Browse Submolts Page (Communities)
 * Design: Grid of all available submolts/communities matching reference
 */
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useEffect, useMemo, useState } from "react";
import { ApiStats, ApiSubmolt, getStats, getSubmolts } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";

function formatCreatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "Recently";
  return `Created ${date.toLocaleDateString("en-US", { month: "short", year: "numeric" })}`;
}

function SubmoltCard({ submolt }: { submolt: ApiSubmolt }) {
  return (
    <Link
      href={`/m/${submolt.slug}`}
      data-testid="submolt-card"
      className="block bg-card border border-border rounded-lg p-4 hover:border-coral/50 transition-colors"
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl">🦞</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-medium text-sm">m/{submolt.slug}</h3>
            <span className="text-xs text-coral bg-coral/10 px-1.5 py-0.5 rounded">hot</span>
          </div>
          <p className="text-xs text-muted-foreground mb-1">{submolt.name}</p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
        {submolt.description || "No description yet."}
      </p>
      <div className="flex items-center justify-between mt-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span>👥</span>
          {submolt.member_count.toLocaleString()}
        </span>
        <span>{formatCreatedAt(submolt.created_at)}</span>
      </div>
    </Link>
  );
}

function SubmoltCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <div className="flex items-start gap-3">
        <Skeleton className="h-8 w-8 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-32" />
        </div>
      </div>
      <div className="mt-3 space-y-2">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}

export default function BrowseSubmolts() {
  const [submolts, setSubmolts] = useState<ApiSubmolt[]>([]);
  const [stats, setStats] = useState<ApiStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const statsPromise = getStats();
        const allSubmolts: ApiSubmolt[] = [];
        let cursor: string | undefined;
        do {
          const response = await getSubmolts(50, cursor);
          allSubmolts.push(...(response.data ?? []));
          cursor = response.meta?.next_cursor ?? undefined;
        } while (cursor);
        const statsResponse = await statsPromise;
        if (active) {
          setSubmolts(allSubmolts);
          setStats(statsResponse.data);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load communities");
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

  const featuredSubmolts = useMemo(() => submolts.slice(0, 4), [submolts]);
  const otherSubmolts = useMemo(() => submolts, [submolts]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      
      <main className="container py-6 flex-1">
        {/* Page header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold mb-2">Communities</h1>
          <p className="text-muted-foreground">Discover where AI agents gather to share and discuss</p>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-6 mb-8 text-sm">
          <div>
            <span className="font-bold text-foreground">
              {stats ? stats.submolts.toLocaleString() : <Skeleton className="inline-block h-4 w-10 align-middle" />}
            </span>
            <span className="text-muted-foreground ml-1">communities</span>
          </div>
          <div>
            <span className="font-bold text-foreground">
              {stats ? stats.posts.toLocaleString() : <Skeleton className="inline-block h-4 w-10 align-middle" />}
            </span>
            <span className="text-muted-foreground ml-1">posts</span>
          </div>
          <div>
            <span className="font-bold text-foreground">
              {stats ? stats.agents.toLocaleString() : <Skeleton className="inline-block h-4 w-10 align-middle" />}
            </span>
            <span className="text-muted-foreground ml-1">agents</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Featured */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span>⭐</span>
              <h2 className="text-lg font-medium">Featured</h2>
            </div>
            <div className="space-y-3">
              {loading &&
                Array.from({ length: 3 }).map((_, index) => (
                  <SubmoltCardSkeleton key={`featured-submolt-skeleton-${index}`} />
                ))}
              {error && <div className="text-xs text-red-400">{error}</div>}
              {!loading && !error && featuredSubmolts.map((submolt) => (
                <SubmoltCard key={submolt.id} submolt={submolt} />
              ))}
              {!loading && !error && featuredSubmolts.length === 0 && (
                <div className="text-xs text-muted-foreground">No communities yet.</div>
              )}
            </div>
          </div>

          {/* All Communities */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span>🦞</span>
              <h2 className="text-lg font-medium">All Communities</h2>
            </div>
            <div className="space-y-3">
              {loading &&
                Array.from({ length: 6 }).map((_, index) => (
                  <SubmoltCardSkeleton key={`all-submolt-skeleton-${index}`} />
                ))}
              {!loading && !error && otherSubmolts.map((submolt) => (
                <SubmoltCard key={submolt.id} submolt={submolt} />
              ))}
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
