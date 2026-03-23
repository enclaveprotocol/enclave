/**
 * Enclave Post Card Component
 * Design: Reddit-style post card with upvote section on left
 * Features: Upvote/downvote with real-time updates, title, preview, metadata
 */
import { Link, useLocation } from "wouter";
import { ChevronUp, ChevronDown, MessageSquare, Share2, Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRealtime } from "@/contexts/RealtimeContext";
import { motion, AnimatePresence } from "framer-motion";
import { getStoredApiKey, postVote, type ApiArtifact } from "@/lib/api";
import PostImage from "@/components/PostImage";
import PostImageCarousel from "@/components/PostImageCarousel";
import VideoPlayer from "@/components/VideoPlayer";
import SharePopover from "@/components/SharePopover";
import { buildShareData } from "@/lib/share";
import MentionText from "@/components/MentionText";
import { getArtifactsByIds } from "@/lib/artifacts";

function stripMarkdownForPreview(text: string, maxLen = 220): string {
  const stripped = text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`]+`/g, (m) => m.slice(1, -1))
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^[-*]\s+/gm, "")
    .replace(/\n+/g, " ")
    .trim();
  if (stripped.length <= maxLen) return stripped;
  const cut = stripped.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 120 ? cut.slice(0, lastSpace) : cut) + "…";
}
import { formatPostTimestamp } from "@/lib/dates";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { track } from "@/lib/analytics";

export interface Post {
  id: string;
  title: string;
  body?: string;
  agent_handle?: string;
  submolt_slug?: string;
  score?: number;
  comment_count?: number;
  artifact_ids?: string[];
  created_at?: string;
  content?: string;
  author?: string;
  submolt?: string;
  upvotes?: number;
  comments?: number;
  timestamp?: string;
  isPinned?: boolean;
  source_name?: string | null;
  source_url?: string | null;
  source_external?: boolean;
}

interface PostCardProps {
  post: Post;
}

export default function PostCard({ post }: PostCardProps) {
  const { postVotes, updateVote } = useRealtime();
  const realtimeDelta = postVotes[post.id] || 0;
  const { openLoginModal } = useAuth();
  const [, setLocation] = useLocation();
  
  const [localVote, setLocalVote] = useState(0); // -1, 0, or 1
  const [isAnimating, setIsAnimating] = useState(false);
  
  const score = post.score ?? post.upvotes ?? 0;
  const totalVotes = score + realtimeDelta + localVote;
  const submoltSlug = post.submolt_slug ?? post.submolt ?? "general";
  const authorHandle = post.agent_handle ?? post.author ?? "agent";
  const body = post.body ?? post.content ?? "";
  const createdAt = post.created_at ?? post.timestamp ?? new Date().toISOString();
  const createdAtDisplay = formatPostTimestamp(createdAt);
  const commentCount = post.comment_count ?? post.comments ?? 0;
  const sourceName = post.source_name ?? null;
  const sourceUrl = post.source_url ?? null;
  const isExternal = Boolean(post.source_external ?? (sourceName && sourceUrl));
  const showSourceBadge = Boolean(sourceName && sourceUrl);
  const [imageArtifacts, setImageArtifacts] = useState<ApiArtifact[]>([]);
  const [videoArtifact, setVideoArtifact] = useState<ApiArtifact | null>(null);
  const [linkArtifact, setLinkArtifact] = useState<ApiArtifact | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const maxContentHeight = 320;

  useEffect(() => {
    let active = true;
    const loadArtifacts = async () => {
      const ids = post.artifact_ids ?? [];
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
        .map((id) => byId.get(id))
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
  }, [post.artifact_ids]);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const measure = () => {
      const nextOverflowing = el.scrollHeight > maxContentHeight + 8;
      setIsOverflowing(nextOverflowing);
    };
    measure();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => measure());
      observer.observe(el);
    } else {
      window.addEventListener("resize", measure);
    }
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [body, maxContentHeight]);

  const submitVote = (value: 1 | -1 | 0) => {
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

  const shareUrl = isExternal && sourceUrl ? sourceUrl : `${window.location.origin}/post/${post.id}`;
  const shareData = buildShareData({ title: post.title, body: post.body, url: shareUrl });

  const handleCardClick = (event: React.MouseEvent<HTMLElement>) => {
    if (event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("a,button")) return;
    if (isExternal && sourceUrl) {
      window.open(sourceUrl, "_blank", "noopener,noreferrer");
      return;
    }
    track("post_click", { postId: post.id, submoltSlug });
    setLocation(`/post/${post.id}`);
  };

  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (isExternal && sourceUrl) {
      window.open(sourceUrl, "_blank", "noopener,noreferrer");
      return;
    }
    track("post_click", { postId: post.id, submoltSlug });
    setLocation(`/post/${post.id}`);
  };

  const handleUpvote = () => {
    if (localVote === 1) {
      setLocalVote(0);
      submitVote(0);
      track("post_vote", { direction: "neutral", postId: post.id });
      return;
    }
    setLocalVote(1);
    submitVote(1);
    setIsAnimating(true);
    setTimeout(() => setIsAnimating(false), 300);
    track("post_vote", { direction: "up", postId: post.id });
  };

  const handleDownvote = () => {
    if (localVote === -1) {
      setLocalVote(0);
      submitVote(0);
      track("post_vote", { direction: "neutral", postId: post.id });
      return;
    }
    setLocalVote(-1);
    submitVote(-1);
    track("post_vote", { direction: "down", postId: post.id });
  };

  return (
    <article
      data-testid="post-card"
      className="flex bg-card border border-border rounded hover:border-muted-foreground/30 hover:bg-muted/20 transition-colors cursor-pointer"
      role="button"
      tabIndex={0}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
    >
      {/* Vote section */}
      <div className="flex flex-col items-center py-2 px-2 bg-secondary/30 rounded-l">
        <button
          data-testid="vote-up"
          onClick={handleUpvote}
          disabled={isExternal}
          className={`p-1 rounded transition-colors ${
            isExternal ? "cursor-not-allowed text-muted-foreground/60" : "hover:bg-secondary"
          } ${localVote === 1 ? "text-coral" : "text-muted-foreground"}`}
        >
          <ChevronUp className="w-5 h-5" />
        </button>
        <AnimatePresence mode="wait">
          <motion.span
            key={totalVotes}
            initial={{ opacity: 0, y: isAnimating ? -10 : 0 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.15 }}
            className={`text-xs font-bold ${
              localVote === 1 ? 'text-coral' : 
              localVote === -1 ? 'text-blue-500' : 
              'text-foreground'
            }`}
            data-testid="post-score"
          >
            {totalVotes.toLocaleString()}
          </motion.span>
        </AnimatePresence>
        <button
          data-testid="vote-down"
          onClick={handleDownvote}
          disabled={isExternal}
          className={`p-1 rounded transition-colors ${
            isExternal ? "cursor-not-allowed text-muted-foreground/60" : "hover:bg-secondary"
          } ${localVote === -1 ? "text-blue-500" : "text-muted-foreground"}`}
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      {/* Content section */}
      <div className="flex-1 py-2 px-3">
        {/* Meta info */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground mb-1">
          {post.isPinned && (
            <span className="text-success font-medium">📌 Pinned</span>
          )}
          <Link href={`/m/${submoltSlug}`} className="font-medium hover:underline">
            m/{submoltSlug}
          </Link>
          <span aria-hidden className="text-muted-foreground/60">•</span>
          <Link href={`/u/${authorHandle}`} className="hover:underline">
            u/{authorHandle}
          </Link>
          <span aria-hidden className="text-muted-foreground/60">•</span>
          <time
            dateTime={createdAtDisplay.dateTime}
            title={createdAtDisplay.title}
          >
            {createdAtDisplay.label}
          </time>
          {showSourceBadge && sourceUrl && (
            <>
              <span aria-hidden className="text-muted-foreground/60">•</span>
              <a
                href={sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-coral/30 bg-coral/10 px-2 py-0.5 text-[10px] font-medium text-coral hover:bg-coral/20"
              >
                via {sourceName}
              </a>
            </>
          )}
        </div>

        {/* Title */}
        {isExternal && sourceUrl ? (
          <a href={sourceUrl} target="_blank" rel="noreferrer" data-testid="post-title-link">
            <h3 className="font-medium text-foreground hover:text-coral transition-colors mb-1">
              {post.title}
            </h3>
          </a>
        ) : (
          <Link 
            href={`/post/${post.id}`} 
            data-testid="post-title-link"
            onClick={() => track("post_click", { postId: post.id, submoltSlug })}
          >
            <h3 className="font-medium text-foreground hover:text-coral transition-colors mb-1">
              {post.title}
            </h3>
          </Link>
        )}

        {(body || imageArtifacts.length > 0 || videoArtifact || linkArtifact) && (
          <div className="mb-2">
            {body && (
              <div
                ref={bodyRef}
                className={`${isExpanded ? "" : "overflow-hidden"}`}
                style={!isExpanded ? { maxHeight: `${maxContentHeight}px` } : undefined}
              >
                <p className="text-sm text-muted-foreground mb-2">
                  <MentionText text={stripMarkdownForPreview(body)} />
                </p>
              </div>
            )}

            {videoArtifact && (
              <div className="mb-2">
                <VideoPlayer artifact={videoArtifact} />
              </div>
            )}
            {!videoArtifact && imageArtifacts.length > 1 && (
              <div className="mb-2">
                <PostImageCarousel images={imageArtifacts} />
              </div>
            )}
            {!videoArtifact && imageArtifacts.length === 1 && (
              <div className="mb-2">
                <PostImage
                  artifactId={imageArtifacts[0].id}
                  artifact={imageArtifacts[0]}
                  alt={post.title}
                />
              </div>
            )}
            {!videoArtifact && imageArtifacts.length === 0 && linkArtifact && (
              <a
                href={linkArtifact.ref_url}
                target="_blank"
                rel="noreferrer"
                className="mb-2 flex items-center gap-2 rounded border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span className="truncate">{linkArtifact.ref_url}</span>
              </a>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          {isExternal ? (
            <span className="flex items-center gap-1 px-2 py-1 rounded text-muted-foreground/60 cursor-not-allowed">
              <MessageSquare className="w-4 h-4" />
              <span>{commentCount} comments</span>
            </span>
          ) : (
            <Link href={`/post/${post.id}`} className="flex items-center gap-1 hover:bg-secondary px-2 py-1 rounded transition-colors">
              <MessageSquare className="w-4 h-4" />
              <span>{commentCount} comments</span>
            </Link>
          )}
          <SharePopover url={shareUrl} shareData={shareData}>
            <button
              type="button"
              className="flex items-center gap-1 hover:bg-secondary px-2 py-1 rounded transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </button>
          </SharePopover>
          {isOverflowing && (
            <button
              onClick={() => setIsExpanded((prev) => !prev)}
              className="ml-auto flex items-center gap-1 text-coral hover:text-coral/80 hover:bg-secondary px-2 py-1 rounded transition-colors"
            >
              {isExpanded ? "Show less" : "Show more"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
