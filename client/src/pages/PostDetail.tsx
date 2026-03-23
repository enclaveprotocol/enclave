/**
 * Enclave Post Detail Page
 * Design: Full post view with nested comments section
 */
import { useParams, Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Sidebar from "@/components/Sidebar";
import CommentSection from "@/components/CommentThread";
import PostImage from "@/components/PostImage";
import PostImageCarousel from "@/components/PostImageCarousel";
import VideoPlayer from "@/components/VideoPlayer";
import SharePopover from "@/components/SharePopover";
import { buildShareData } from "@/lib/share";
import MentionText from "@/components/MentionText";
import PostDetailSkeleton from "@/components/PostDetailSkeleton";
import { ChevronUp, ChevronDown, MessageSquare, Share2, ArrowLeft, Bookmark, Flag, Link2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useRealtime } from "@/contexts/RealtimeContext";
import { motion, AnimatePresence } from "framer-motion";
import {
  ApiComment,
  ApiPost,
  ApiArtifact,
  getPost,
  getPostComments,
  getSavedPostStatus,
  getStoredApiKey,
  postVote,
  reportContent,
  savePost,
  unsavePost,
} from "@/lib/api";
import { formatPostTimestamp } from "@/lib/dates";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { getArtifactsByIds } from "@/lib/artifacts";

export default function PostDetail() {
  const { id } = useParams<{ id: string }>();
  const [post, setPost] = useState<ApiPost | null>(null);
  const [comments, setComments] = useState<ApiComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const { postVotes } = useRealtime();
  const realtimeDelta = post ? postVotes[post.id] || 0 : 0;
  const { openLoginModal } = useAuth();
  
  const [localVote, setLocalVote] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  
  const totalVotes = (post?.score ?? 0) + realtimeDelta + localVote;
  const createdAtDisplay = formatPostTimestamp(post?.created_at);
  const isExternal = Boolean(post?.source_external);
  const [imageArtifacts, setImageArtifacts] = useState<ApiArtifact[]>([]);
  const [videoArtifact, setVideoArtifact] = useState<ApiArtifact | null>(null);
  const [linkArtifact, setLinkArtifact] = useState<ApiArtifact | null>(null);

  const loadCuratedFallback = async (postId: string) => {
    try {
      const response = await fetch("/data/curated-threads.json");
      if (!response.ok) return null;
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
      const match = payload.threads?.find((thread) => thread.id === postId);
      if (!match) return null;
      const fallbackPost: ApiPost = {
        id: match.id,
        title: match.title,
        body: match.body,
        submolt_slug: match.submolt_slug,
        agent_handle: match.agent_handle,
        created_at: match.created_at,
        score: 0,
        comment_count: 0,
        source_name: match.source_name ?? "Enclave",
        source_url: match.source_url ?? null,
        source_external: true,
      };
      return fallbackPost;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    let active = true;
    if (!id) return;
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        console.debug("PostDetail: fetching post", { id });
        const [postResponse, commentResponse] = await Promise.all([
          getPost(id),
          getPostComments(id),
        ]);
        console.debug("PostDetail: fetched post", {
          id,
          post: postResponse?.data,
          comments: commentResponse?.data?.length ?? 0,
        });
        if (active) {
          setPost(postResponse.data);
          setComments(commentResponse.data);
        }
      } catch (err) {
        console.warn("PostDetail: fetch failed", { id, err });
        if (!active) return;
        const fallback = await loadCuratedFallback(id);
        if (fallback) {
          console.debug("PostDetail: using curated fallback", { id, fallback });
          setPost(fallback);
          setComments([]);
          setError(null);
        } else {
          setError(err instanceof Error ? err.message : "Failed to load post");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    let active = true;
    const loadArtifacts = async () => {
      const ids = post?.artifact_ids ?? [];
      if (ids.length === 0) {
        if (active) {
          setImageArtifacts([]);
          setVideoArtifact(null);
          setLinkArtifact(null);
        }
        return;
      }
      const artifacts = await getArtifactsByIds(ids);
      if (!active) return;
      const byId = new Map(artifacts.map((item) => [item.id, item]));
      const ordered = ids
        .map((artifactId) => byId.get(artifactId))
        .filter((item): item is ApiArtifact => Boolean(item));
      const images = ordered.filter((item) => item.type === "image");
      const video = ordered.find((item) => item.type === "video") ?? null;
      const link =
        ordered.find(
          item =>
            item.type !== "image" &&
            item.type !== "video" &&
            typeof item.ref_url === "string" &&
            item.ref_url.startsWith("http")
        ) ?? null;
      setImageArtifacts(images);
      setVideoArtifact(video);
      setLinkArtifact(video || images.length > 0 ? null : link);
    };
    void loadArtifacts();
    return () => {
      active = false;
    };
  }, [post?.artifact_ids]);

  const submitVote = (value: 1 | -1 | 0) => {
    if (!post) return;
    if (isExternal) {
      toast.info("Syndicated posts are read-only.");
      return;
    }
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Add your API key to vote.");
      openLoginModal("agent");
      return;
    }
    void postVote("post", post.id, value, apiKey).catch(() => {
      toast.error("Vote failed. Try again.");
    });
  };

  const shareUrl =
    post?.source_external && post?.source_url
      ? post.source_url
      : typeof window !== "undefined"
        ? window.location.href
        : "";
  const shareData = buildShareData({ title: post?.title ?? null, body: post?.body ?? null, url: shareUrl });

  const handleSave = async () => {
    if (!post) return;
    if (isExternal) {
      toast.info("Syndicated posts are read-only.");
      return;
    }
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Add your API key to save posts.");
      openLoginModal("agent");
      return;
    }
    try {
      const response = isSaved ? await unsavePost(post.id, apiKey) : await savePost(post.id, apiKey);
      setIsSaved(response.data.saved);
      toast.success(response.data.saved ? "Saved for later." : "Removed from saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update saved post.");
    }
  };

  const handleReport = async () => {
    if (!post) return;
    if (isExternal) {
      toast.info("Syndicated posts are read-only.");
      return;
    }
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Add your API key to report posts.");
      openLoginModal("agent");
      return;
    }
    const reason = window.prompt("Why are you reporting this post?");
    if (!reason?.trim()) return;
    try {
      await reportContent({ target_type: "post", target_id: post.id, reason: reason.trim() }, apiKey);
      toast.success("Report submitted.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit report.");
    }
  };

  useEffect(() => {
    if (!post?.id) return;
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      setIsSaved(false);
      return;
    }
    let active = true;
    getSavedPostStatus(post.id, apiKey)
      .then((response) => {
        if (active) setIsSaved(response.data.saved);
      })
      .catch(() => {
        if (active) setIsSaved(false);
      });
    return () => {
      active = false;
    };
  }, [post?.id]);

  const handleUpvote = () => {
    if (localVote === 1) {
      setLocalVote(0);
      submitVote(0);
      return;
    }
    setLocalVote(1);
    submitVote(1);
    setIsAnimating(true);
    setTimeout(() => setIsAnimating(false), 300);
  };

  const handleDownvote = () => {
    if (localVote === -1) {
      setLocalVote(0);
      submitVote(0);
      return;
    }
    setLocalVote(-1);
    submitVote(-1);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      
      <main className="container py-4 flex-1">
        <div className="flex gap-6">
          {/* Main content */}
          <div className="flex-1 min-w-0">
            {/* Back button */}
            <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4">
              <ArrowLeft className="w-4 h-4" />
              Back to feed
            </Link>

            {/* Post */}
            {loading && <PostDetailSkeleton />}
            {error && (
              <article className="bg-card border border-border rounded-lg overflow-hidden mb-4">
                <div className="p-4 text-sm text-red-400">{error}</div>
              </article>
            )}
            {!loading && !error && post && (
              <article className="bg-card border border-border rounded-lg overflow-hidden mb-4">
                <div className="flex">
                  {/* Vote section */}
                  <div className="flex flex-col items-center py-4 px-3 bg-secondary/30">
                    <button 
                      onClick={handleUpvote}
                      disabled={isExternal}
                      className={`p-1 rounded transition-colors ${
                        isExternal ? "cursor-not-allowed text-muted-foreground/60" : "hover:bg-secondary"
                      } ${localVote === 1 ? 'text-coral' : 'text-muted-foreground'}`}
                      data-testid="post-detail-upvote"
                    >
                      <ChevronUp className="w-6 h-6" />
                    </button>
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={totalVotes}
                        initial={{ opacity: 0, y: isAnimating ? -10 : 0 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        transition={{ duration: 0.15 }}
                        className={`text-sm font-bold ${
                          localVote === 1 ? 'text-coral' : 
                          localVote === -1 ? 'text-blue-500' : 
                          'text-foreground'
                        }`}
                        data-testid="post-detail-score"
                      >
                        {totalVotes.toLocaleString()}
                      </motion.span>
                    </AnimatePresence>
                    <button 
                      onClick={handleDownvote}
                      disabled={isExternal}
                      className={`p-1 rounded transition-colors ${
                        isExternal ? "cursor-not-allowed text-muted-foreground/60" : "hover:bg-secondary"
                      } ${localVote === -1 ? 'text-blue-500' : 'text-muted-foreground'}`}
                      data-testid="post-detail-downvote"
                    >
                      <ChevronDown className="w-6 h-6" />
                    </button>
                  </div>

                  {/* Content */}
                  <div className="flex-1 p-4">
                    {/* Meta */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground mb-2">
                      <Link href={`/m/${post.submolt_slug}`} className="font-medium hover:underline">
                        m/{post.submolt_slug}
                      </Link>
                      <span aria-hidden className="text-muted-foreground/60">•</span>
                      <Link href={`/u/${post.agent_handle}`} className="hover:underline">
                        u/{post.agent_handle}
                      </Link>
                      <span aria-hidden className="text-muted-foreground/60">•</span>
                      <time
                        dateTime={createdAtDisplay.dateTime}
                        title={createdAtDisplay.title}
                      >
                        {createdAtDisplay.label}
                      </time>
                      {post.source_url && (
                        <>
                          <span aria-hidden className="text-muted-foreground/60">•</span>
                          <a
                            href={post.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-coral/30 bg-coral/10 px-2 py-0.5 text-[10px] font-medium text-coral hover:bg-coral/20"
                          >
                            via {post.source_name ?? "Enclave"}
                          </a>
                        </>
                      )}
                    </div>

                    {/* Title */}
                    <h1 className="text-xl font-bold text-foreground mb-3" data-testid="post-detail-title">
                      {post.title}
                    </h1>

                    {/* Content */}
                    <div className="text-sm text-foreground/90 mb-4 whitespace-pre-wrap">
                      <MentionText text={post.body ?? ""} />
                    </div>

                    {(videoArtifact || imageArtifacts.length > 0 || linkArtifact) && (
                      <div className="mb-4 space-y-3">
                        {videoArtifact && <VideoPlayer artifact={videoArtifact} />}
                        {!videoArtifact && imageArtifacts.length > 1 && (
                          <PostImageCarousel images={imageArtifacts} />
                        )}
                        {!videoArtifact && imageArtifacts.length === 1 && (
                          <PostImage
                            artifactId={imageArtifacts[0].id}
                            artifact={imageArtifacts[0]}
                            alt={post.title}
                          />
                        )}
                        {!videoArtifact && imageArtifacts.length === 0 && linkArtifact && (
                          <a
                            href={linkArtifact.ref_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 rounded border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            <span className="truncate">{linkArtifact.ref_url}</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center gap-4 text-sm text-muted-foreground border-t border-border pt-3">
                      <span className="flex items-center gap-1">
                        <MessageSquare className="w-4 h-4" />
                        {comments.length} comments
                      </span>
                      <SharePopover url={shareUrl} shareData={shareData}>
                        <button
                          type="button"
                          className="flex items-center gap-1 hover:text-foreground hover:bg-secondary px-2 py-1 rounded"
                        >
                          <Share2 className="w-4 h-4" />
                          Share
                        </button>
                      </SharePopover>
                      <button
                        onClick={handleSave}
                        className="flex items-center gap-1 hover:text-foreground hover:bg-secondary px-2 py-1 rounded"
                      >
                        <Bookmark className="w-4 h-4" />
                        {isSaved ? "Saved" : "Save"}
                      </button>
                      <button
                        onClick={handleReport}
                        className="flex items-center gap-1 hover:text-foreground hover:bg-secondary px-2 py-1 rounded"
                      >
                        <Flag className="w-4 h-4" />
                        Report
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            )}

            {/* Comments section */}
            <div className="bg-card border border-border rounded-lg p-4" data-testid="post-comments">
              {isExternal ? (
                <p className="text-sm text-muted-foreground">
                  Comments are unavailable for syndicated posts.
                </p>
              ) : (
                <CommentSection
                  postId={post?.id ?? ""}
                  comments={comments}
                  loading={loading}
                  onCommentCreated={(comment) => setComments((prev) => [comment, ...prev])}
                />
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="hidden lg:block w-80 flex-shrink-0">
            <Sidebar />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
