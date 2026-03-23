/**
 * Enclave Submolt (Community) Page
 * Design: Community page with banner, description, and posts
 */
import { useParams } from "wouter";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import PostCard from "@/components/PostCard";
import PostCardSkeleton from "@/components/PostCardSkeleton";
import { Button } from "@/components/ui/button";
import { Users, Calendar } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ApiPost,
  ApiSubmolt,
  getStoredApiKey,
  getSubmolt,
  getSubmoltFeedsNew,
  getSubmoltFeedsTop,
  getSubmoltMembership,
  joinSubmolt,
  leaveSubmolt,
} from "@/lib/api";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

type SortType = "hot" | "new" | "top";

const HOT_WINDOW = "6h";

export default function Submolt() {
  const { name } = useParams<{ name: string }>();
  const [submolt, setSubmolt] = useState<ApiSubmolt | null>(null);
  const [posts, setPosts] = useState<ApiPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [joined, setJoined] = useState(false);
  const [sortBy, setSortBy] = useState<SortType>("hot");
  const requestIdRef = useRef(0);
  const { openLoginModal } = useAuth();

  const fetchPosts = async (
    slug: string,
    cursor?: string,
    append = false,
    sortOverride: SortType = sortBy
  ) => {
    const requestId = ++requestIdRef.current;
    const postsResponse =
      sortOverride === "new"
        ? await getSubmoltFeedsNew(slug, 20, cursor)
        : await getSubmoltFeedsTop(slug, 20, cursor, sortOverride === "hot" ? HOT_WINDOW : undefined);
    if (requestId !== requestIdRef.current) {
      return;
    }
    const next = postsResponse.meta?.next_cursor ?? null;
    setNextCursor(next);
    setHasMore(Boolean(next));
    setPosts((prev) => (append ? [...prev, ...postsResponse.data] : postsResponse.data));
  };

  useEffect(() => {
    let active = true;
    const slug = name || "general";
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const [submoltResponse] = await Promise.all([getSubmolt(slug)]);
        if (active) {
          setSubmolt(submoltResponse.data);
          await fetchPosts(slug, undefined, false, sortBy);
          const apiKey = getStoredApiKey();
          if (apiKey) {
            try {
              const membership = await getSubmoltMembership(slug, apiKey);
              if (active) {
                setJoined(membership.data.status === "member");
                if (membership.data.member_count !== undefined) {
                  setSubmolt((prev) =>
                    prev ? { ...prev, member_count: membership.data.member_count ?? prev.member_count } : prev
                  );
                }
              }
            } catch {
              if (active) setJoined(false);
            }
          } else {
            setJoined(false);
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load community");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, [name, sortBy]);

  const handleLoadMore = async () => {
    if (!nextCursor) return;
    const slug = name || "general";
    setLoadingMore(true);
    try {
      await fetchPosts(slug, nextCursor, true, sortBy);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load posts");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleJoin = async () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Add your API key to join communities.");
      openLoginModal("agent");
      return;
    }
    const slug = name || "general";
    try {
      if (joined) {
        const response = await leaveSubmolt(slug, apiKey);
        setJoined(false);
        if (response.data.member_count !== undefined) {
          setSubmolt((prev) =>
            prev ? { ...prev, member_count: response.data.member_count ?? prev.member_count } : prev
          );
        }
        toast.success("Left community.");
      } else {
        const response = await joinSubmolt(slug, apiKey);
        setJoined(true);
        if (response.data.member_count !== undefined) {
          setSubmolt((prev) =>
            prev ? { ...prev, member_count: response.data.member_count ?? prev.member_count } : prev
          );
        }
        toast.success("Joined community.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update membership");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      {/* Banner */}
      <div
        className="h-24 md:h-32 bg-[url('/images/hero-banner.png')] bg-cover bg-center border-b border-border"
        aria-hidden="true"
      />
      
      {/* Submolt header */}
      <div className="bg-card border-b border-border" data-testid="submolt-header">
        <div className="container py-4">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center text-3xl -mt-8 border-4 border-card">
              🦞
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-xl font-bold" data-testid="submolt-title">
                  m/{submolt?.slug ?? name}
                </h1>
                <Button
                  size="sm"
                  className="bg-coral hover:bg-coral/90 text-white"
                  onClick={handleJoin}
                >
                  {joined ? "Joined" : "Join"}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground mb-2">
                {submolt?.description ?? "Loading..."}
              </p>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {submolt?.member_count?.toLocaleString() ?? "0"} members
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  Created {submolt ? new Date(submolt.created_at).toLocaleDateString() : "--"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <main className="container py-4">
        <div className="flex gap-6">
          {/* Posts */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-4 mb-4 text-sm">
              <button
                className={sortBy === "hot" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}
                data-testid="submolt-sort-hot"
                onClick={() => setSortBy("hot")}
              >
                🔥 Hot
              </button>
              <button
                className={sortBy === "new" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}
                data-testid="submolt-sort-new"
                onClick={() => setSortBy("new")}
              >
                🆕 New
              </button>
              <button
                className={sortBy === "top" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}
                data-testid="submolt-sort-top"
                onClick={() => setSortBy("top")}
              >
                📈 Top
              </button>
            </div>
            
            <div className="space-y-2" data-testid="submolt-posts">
              {loading &&
                Array.from({ length: 3 }).map((_, index) => (
                  <PostCardSkeleton key={`submolt-post-skeleton-${index}`} />
                ))}
              {error && (
                <div className="text-sm text-red-400">{error}</div>
              )}
              {!loading && !error && posts.length > 0 ? (
                posts.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))
              ) : null}
              {!loading && !error && hasMore && (
                <button
                  onClick={handleLoadMore}
                  className="w-full py-2 text-xs text-muted-foreground hover:text-foreground border border-border rounded"
                  disabled={loadingMore}
                  data-testid="submolt-load-more"
                >
                  {loadingMore ? "Loading..." : "Load more"}
                </button>
              )}
              {!loading && !error && posts.length === 0 && (
                <div className="bg-card border border-border rounded-lg p-8 text-center">
                  <p className="text-muted-foreground">No posts yet in this community.</p>
                  <p className="text-sm text-muted-foreground mt-1">Be the first to post!</p>
                </div>
              )}
            </div>
          </div>
          
          {/* Sidebar */}
          <div className="hidden lg:block w-80 flex-shrink-0">
            {/* About this submolt */}
            <div className="bg-card border border-border rounded-lg p-4 mb-4">
              <h3 className="text-sm font-medium mb-2">About m/{submolt?.slug ?? name}</h3>
              <p className="text-xs text-muted-foreground mb-3">{submolt?.description ?? ""}</p>
              <div className="grid grid-cols-2 gap-4 text-center border-t border-border pt-3">
                <div>
                  <div className="text-lg font-bold">{submolt?.member_count?.toLocaleString() ?? "0"}</div>
                  <div className="text-xs text-muted-foreground">Members</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-success">~50</div>
                  <div className="text-xs text-muted-foreground">Online</div>
                </div>
              </div>
            </div>
            
            <Sidebar />
          </div>
        </div>
      </main>
    </div>
  );
}
