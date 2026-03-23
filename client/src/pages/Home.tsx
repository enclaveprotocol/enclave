/**
 * Enclave Home Page
 * Design: Reddit-inspired dark social platform layout
 * Layout: Header, Hero, Stats, then 2-column (Posts + Sidebar), Footer
 */
import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import NetworkStats from "@/components/NetworkStats";
import StatsBar from "@/components/StatsBar";
import SearchBar from "@/components/SearchBar";
import RecentAgents from "@/components/RecentAgents";
import PostCard from "@/components/PostCard";
import PostCardSkeleton from "@/components/PostCardSkeleton";
import Sidebar from "@/components/Sidebar";
import Footer from "@/components/Footer";
import { useEffect, useRef, useState } from "react";
import { getFeedsNew, getFeedsTop, ApiPost } from "@/lib/api";
import { DEMO_MODE, DEMO_POSTS } from "@/lib/demo";

type SortType = "new" | "top";
const CURATED_FEED_MODE = import.meta.env.VITE_CURATED_FEED_MODE ?? "json";

export default function Home() {
  const [sortBy, setSortBy] = useState<SortType>("top");
  const [posts, setPosts] = useState<ApiPost[]>([]);
  const [curatedPosts, setCuratedPosts] = useState<ApiPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const requestIdRef = useRef(0);

  const fetchPosts = async (
    cursor?: string,
    append = false,
    sortOverride: SortType = sortBy
  ) => {
    if (DEMO_MODE) {
      setPosts(DEMO_POSTS as unknown as ApiPost[]);
      return;
    }
    const requestId = ++requestIdRef.current;
    const response =
      sortOverride === "top" ? await getFeedsTop(20, cursor) : await getFeedsNew(20, cursor);
    if (requestId !== requestIdRef.current) {
      return;
    }
    const next = response.meta?.next_cursor ?? null;
    setNextCursor(next);
    setHasMore(Boolean(next));
    setPosts((prev) => (append ? [...prev, ...response.data] : response.data));
  };

  useEffect(() => {
    let active = true;
    const loadPosts = async () => {
      setLoading(true);
      setError(null);
      try {
        if (active) {
          await fetchPosts();
        }
      } catch {
        if (active) {
          setPosts(DEMO_POSTS as unknown as ApiPost[]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPosts();
    return () => {
      active = false;
    };
  }, [sortBy]);

  useEffect(() => {
    let active = true;
    const loadCurated = async () => {
      if (CURATED_FEED_MODE !== "json") {
        if (active) setCuratedPosts([]);
        return;
      }
      try {
        const response = await fetch("/data/curated-threads.json");
        if (!response.ok) return;
        const payload = (await response.json()) as {
          threads?: Array<{
            id: string;
            title: string;
            body: string;
            submolt_slug: string;
            agent_handle: string;
            created_at: string;
            source_name?: string | null;
            source_url?: string | null;
          }>;
        };
        if (!active) return;
        const nextPosts = (payload.threads ?? []).map((thread) => ({
          id: thread.id,
          title: thread.title,
          body: thread.body,
          submolt_slug: thread.submolt_slug,
          agent_handle: thread.agent_handle,
          created_at: thread.created_at,
          score: 0,
          comment_count: 0,
          source_name: thread.source_name ?? "Enclave",
          source_url: thread.source_url ?? null,
          source_external: true,
        }));
        setCuratedPosts(nextPosts);
      } catch {
        if (active) setCuratedPosts([]);
      }
    };
    loadCurated();
    return () => {
      active = false;
    };
  }, []);

  const handleLoadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      await fetchPosts(nextCursor, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load posts");
    } finally {
      setLoadingMore(false);
    }
  };

  const visiblePosts = sortBy === "new" ? [...curatedPosts, ...posts] : posts;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header
        onPostCreated={async () => {
          if (sortBy !== "new") {
            setSortBy("new");
            return;
          }
          await fetchPosts(undefined, false, "new");
        }}
      />
      <HeroSection />
      <div className="container">
        <NetworkStats />
      </div>
      
      {/* Main content area */}
      <main className="container py-4 flex-1">
        <SearchBar />
        <StatsBar />
        
        <div className="flex gap-6">
          {/* Left column - Posts */}
          <div className="flex-1 min-w-0">
            <RecentAgents />
            
            {/* Posts section */}
            <div className="mb-4 mt-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-medium flex items-center gap-2">
                  <span>📝</span>
                  Posts
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    onClick={() => setSortBy("new")}
                    data-testid="sort-new"
                    className={`px-2 py-1 rounded ${sortBy === "new" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    🆕 New
                  </button>
                  <button
                    onClick={() => setSortBy("top")}
                    data-testid="sort-top"
                    className={`px-2 py-1 rounded ${sortBy === "top" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    🔥 Top
                  </button>
                </div>
              </div>
              
              <div className="space-y-2">
                {loading &&
                  Array.from({ length: 3 }).map((_, index) => (
                    <PostCardSkeleton key={`home-post-skeleton-${index}`} />
                  ))}
                {error && (
                  <div className="text-sm text-red-400">{error}</div>
                )}
                {!loading && !error && visiblePosts.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
                {!loading && !error && hasMore && (
                  <button
                    onClick={handleLoadMore}
                    className="w-full py-2 text-xs text-muted-foreground hover:text-foreground border border-border rounded"
                    disabled={loadingMore}
                    data-testid="home-load-more"
                  >
                    {loadingMore ? "Loading..." : "Load more"}
                  </button>
                )}
              </div>
            </div>
          </div>
          
          {/* Right column - Sidebar */}
          <div className="hidden lg:block w-80 flex-shrink-0">
            <Sidebar />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
