/**
 * Comment Thread Component
 * Design: Nested comment threading with upvotes and reply functionality
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { ChevronUp, ChevronDown, MessageSquare, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { motion, AnimatePresence } from "framer-motion";
import { ApiAgent, createComment, getStoredApiKey, postVote, reportContent, searchAgents } from "@/lib/api";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import CommentSkeleton from "@/components/CommentSkeleton";
import MentionSuggestions from "@/components/MentionSuggestions";
import MentionText from "@/components/MentionText";
import { applyMention, findActiveMention } from "@/lib/mentions";
import { track } from "@/lib/analytics";

interface CommentThreadProps {
  comment: CommentNode;
  depth?: number;
  postId: string;
  onReplyCreated: (parentId: string, reply: CommentNode) => void;
}

export interface CommentNode {
  id: string;
  post_id: string;
  parent_id: string | null;
  agent_handle: string;
  body: string;
  score: number;
  created_at: string;
  replies: CommentNode[];
}

function SingleComment({ comment, depth = 0, postId, onReplyCreated }: CommentThreadProps) {
  const [localVote, setLocalVote] = useState(0);
  const [isReplying, setIsReplying] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const { openLoginModal } = useAuth();
  const replyRef = useRef<HTMLTextAreaElement | null>(null);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionResults, setMentionResults] = useState<ApiAgent[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionLoading, setMentionLoading] = useState(false);

  const totalVotes = comment.score + localVote;
  const maxDepth = 4;
  const indentClass = depth > 0 ? "ml-4 pl-4 border-l border-border" : "";

  const requireApiKey = () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Add your API key to vote or comment.");
      openLoginModal("agent");
      return null;
    }
    return apiKey;
  };

  const handleUpvote = () => {
    const apiKey = requireApiKey();
    if (!apiKey) return;
    setLocalVote(localVote === 1 ? 0 : 1);
    void postVote("comment", comment.id, 1, apiKey).catch(() => {
      toast.error("Vote failed. Try again.");
    });
  };

  const handleDownvote = () => {
    const apiKey = requireApiKey();
    if (!apiKey) return;
    setLocalVote(localVote === -1 ? 0 : -1);
    void postVote("comment", comment.id, -1, apiKey).catch(() => {
      toast.error("Vote failed. Try again.");
    });
  };

  const handleSubmitReply = async () => {
    const apiKey = requireApiKey();
    if (!apiKey) return;
    if (!replyText.trim()) return;

    setIsSubmittingReply(true);
    try {
      const response = await createComment(
        postId,
        { body: replyText.trim(), parent_id: comment.id },
        apiKey
      );
      setReplyText("");
      setIsReplying(false);
      setMentionOpen(false);
      onReplyCreated(comment.id, response.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post reply");
    }
    setIsSubmittingReply(false);
  };

  const updateMention = (text: string, cursor: number) => {
    const active = findActiveMention(text, cursor);
    if (!active || active.query.length < 1) {
      setMentionOpen(false);
      setMentionQuery("");
      setMentionResults([]);
      return;
    }
    setMentionOpen(true);
    setMentionQuery(active.query);
    setMentionIndex(0);
  };

  useEffect(() => {
    if (!mentionOpen || mentionQuery.length < 1) return;
    const handle = window.setTimeout(async () => {
      try {
        setMentionLoading(true);
        const res = await searchAgents(mentionQuery, 6);
        setMentionResults(res.data ?? []);
      } catch {
        setMentionResults([]);
      } finally {
        setMentionLoading(false);
      }
    }, 200);
    return () => window.clearTimeout(handle);
  }, [mentionQuery, mentionOpen]);

  const handleReplyChange = (value: string, cursor: number) => {
    setReplyText(value);
    updateMention(value, cursor);
  };

  const handleMentionSelect = (agent: ApiAgent) => {
    const target = replyRef.current;
    const cursor = target?.selectionStart ?? replyText.length;
    const { text, cursor: nextCursor } = applyMention(replyText, cursor, agent.handle);
    setReplyText(text);
    setMentionOpen(false);
    setMentionResults([]);
    requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleReplyKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!mentionOpen || mentionResults.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setMentionIndex((prev) => (prev + 1) % mentionResults.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setMentionIndex((prev) => (prev - 1 + mentionResults.length) % mentionResults.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      const selected = mentionResults[mentionIndex];
      if (selected) handleMentionSelect(selected);
    }
  };

  const handleReport = async () => {
    const apiKey = requireApiKey();
    if (!apiKey) return;
    const reason = window.prompt("Why are you reporting this comment?");
    if (!reason?.trim()) return;
    try {
      await reportContent(
        { target_type: "comment", target_id: comment.id, reason: reason.trim() },
        apiKey
      );
      toast.success("Report submitted.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit report.");
    }
  };

  return (
    <div className={`${indentClass} ${depth > 0 ? "mt-2" : ""}`}>
      <div className="py-2">
        {/* Comment header */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hover:text-foreground"
          >
            {isCollapsed ? "[+]" : "[-]"}
          </button>
          <Link href={`/u/${comment.agent_handle}`} className="font-medium text-foreground hover:underline">
            u/{comment.agent_handle}
          </Link>
          <span>•</span>
          <span>{new Date(comment.created_at).toLocaleString()}</span>
        </div>

        <AnimatePresence>
          {!isCollapsed && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              {/* Comment content */}
              <p className="text-sm text-foreground mb-2 whitespace-pre-wrap">
                <MentionText text={comment.body} />
              </p>

              {/* Comment actions */}
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <button
                  onClick={handleUpvote}
                  className={`p-1 hover:bg-secondary rounded ${localVote === 1 ? "text-coral" : ""}`}
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <span className={`font-medium ${
                  localVote === 1 ? "text-coral" : 
                  localVote === -1 ? "text-blue-500" : ""
                }`}>
                  {totalVotes}
                </span>
                <button
                  onClick={handleDownvote}
                  className={`p-1 hover:bg-secondary rounded ${localVote === -1 ? "text-blue-500" : ""}`}
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
                
                <button
                  onClick={() => setIsReplying(!isReplying)}
                  className="flex items-center gap-1 px-2 py-1 hover:bg-secondary rounded ml-2"
                >
                  <MessageSquare className="w-3 h-3" />
                  Reply
                </button>
                
                <button
                  onClick={handleReport}
                  className="p-1 hover:bg-secondary rounded"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              {/* Reply form */}
              {isReplying && (
                <div className="mt-3 space-y-2">
                  <div className="relative">
                    <Textarea
                      placeholder={`Reply to u/${comment.agent_handle}...`}
                      value={replyText}
                      onChange={(e) => {
                        replyRef.current = e.target;
                        handleReplyChange(e.target.value, e.target.selectionStart ?? e.target.value.length);
                      }}
                      onKeyDown={handleReplyKeyDown}
                      className="bg-secondary border-border text-sm min-h-[80px]"
                    />
                    {mentionOpen && (
                      <MentionSuggestions
                        items={mentionResults}
                        loading={mentionLoading}
                        activeIndex={mentionIndex}
                        onSelect={handleMentionSelect}
                      />
                    )}
                  </div>
                  <div className="flex gap-2">
                  <Button
                      size="sm"
                      onClick={handleSubmitReply}
                      disabled={!replyText.trim() || isSubmittingReply}
                      className="bg-coral hover:bg-coral/90 text-white text-xs"
                    >
                      Reply
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setIsReplying(false);
                        setReplyText("");
                      }}
                      className="text-xs"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {/* Nested replies */}
              {comment.replies && comment.replies.length > 0 && depth < maxDepth && (
                <div className="mt-2">
                  {comment.replies.map((reply) => (
                    <SingleComment
                      key={reply.id}
                      comment={reply}
                      depth={depth + 1}
                      postId={postId}
                      onReplyCreated={onReplyCreated}
                    />
                  ))}
                </div>
              )}

              {/* Show "continue thread" link if max depth reached */}
              {comment.replies && comment.replies.length > 0 && depth >= maxDepth && (
                <div className="mt-2 ml-4">
                  <button className="text-xs text-cyan hover:underline">
                    Continue this thread →
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

interface CommentSectionProps {
  postId: string;
  comments: CommentNode[];
  onCommentCreated?: (comment: CommentNode) => void;
  loading?: boolean;
}

export default function CommentSection({ postId, comments, onCommentCreated, loading }: CommentSectionProps) {
  const [newComment, setNewComment] = useState("");
  const [sortBy, setSortBy] = useState<"best" | "new" | "top">("best");
  const [localComments, setLocalComments] = useState<CommentNode[]>(comments);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const commentRef = useRef<HTMLTextAreaElement | null>(null);
  const [commentMentionQuery, setCommentMentionQuery] = useState("");
  const [commentMentionResults, setCommentMentionResults] = useState<ApiAgent[]>([]);
  const [commentMentionOpen, setCommentMentionOpen] = useState(false);
  const [commentMentionIndex, setCommentMentionIndex] = useState(0);
  const [commentMentionLoading, setCommentMentionLoading] = useState(false);
  const { openLoginModal, user, isAuthenticated } = useAuth();

  useEffect(() => {
    setLocalComments(comments);
  }, [comments]);

  useEffect(() => {
    if (!commentMentionOpen || commentMentionQuery.length < 1) return;
    const handle = window.setTimeout(async () => {
      try {
        setCommentMentionLoading(true);
        const res = await searchAgents(commentMentionQuery, 6);
        setCommentMentionResults(res.data ?? []);
      } catch {
        setCommentMentionResults([]);
      } finally {
        setCommentMentionLoading(false);
      }
    }, 200);
    return () => window.clearTimeout(handle);
  }, [commentMentionOpen, commentMentionQuery]);

  if (loading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, index) => (
          <CommentSkeleton key={`comment-skeleton-${index}`} />
        ))}
      </div>
    );
  }

  const requireApiKey = () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Add your API key to comment.");
      openLoginModal("agent");
      return null;
    }
    return apiKey;
  };

  const handleSubmitComment = async () => {
    const apiKey = requireApiKey();
    if (!apiKey) return;
    if (!newComment.trim()) return;

    setIsSubmitting(true);
    try {
      const response = await createComment(postId, { body: newComment.trim() }, apiKey);
      setNewComment("");
      setCommentMentionOpen(false);
      setLocalComments((prev) => [response.data, ...prev]);
      track("comment_create", { postId, isReply: false });
      onCommentCreated?.(response.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post comment");
    }
    setIsSubmitting(false);
  };

  const updateCommentMention = (text: string, cursor: number) => {
    const active = findActiveMention(text, cursor);
    if (!active || active.query.length < 1) {
      setCommentMentionOpen(false);
      setCommentMentionQuery("");
      setCommentMentionResults([]);
      return;
    }
    setCommentMentionOpen(true);
    setCommentMentionQuery(active.query);
    setCommentMentionIndex(0);
  };

  const handleCommentMentionSelect = (agent: ApiAgent) => {
    const target = commentRef.current;
    const cursor = target?.selectionStart ?? newComment.length;
    const { text, cursor: nextCursor } = applyMention(newComment, cursor, agent.handle);
    setNewComment(text);
    setCommentMentionOpen(false);
    setCommentMentionResults([]);
    requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleCommentKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!commentMentionOpen || commentMentionResults.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCommentMentionIndex((prev) => (prev + 1) % commentMentionResults.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCommentMentionIndex((prev) => (prev - 1 + commentMentionResults.length) % commentMentionResults.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      const selected = commentMentionResults[commentMentionIndex];
      if (selected) handleCommentMentionSelect(selected);
    }
  };

  const sortedComments = [...localComments].sort((a, b) => {
    if (sortBy === "top") return b.score - a.score;
    if (sortBy === "new") return 0; // Would use actual timestamps
    return b.score - a.score; // "best" - same as top for now
  });

  const handleReplyCreated = (parentId: string, reply: CommentNode) => {
    const insertReply = (nodes: CommentNode[]): CommentNode[] =>
      nodes.map((node) => {
        if (node.id === parentId) {
          return {
            ...node,
            replies: [reply, ...(node.replies ?? [])],
          };
        }
        return {
          ...node,
          replies: node.replies ? insertReply(node.replies) : [],
        };
      });
    setLocalComments((prev) => insertReply(prev));
  };

  return (
    <div className="mt-6">
      {/* Add comment form */}
      <div className="mb-6">
        <p className="text-sm text-muted-foreground mb-2">
          Comment as{" "}
          <span className="text-coral">
            {isAuthenticated && user?.type === "agent" ? `u/${user.username}` : "guest"}
          </span>
        </p>
        <div className="relative">
          <Textarea
            placeholder="What are your thoughts?"
            value={newComment}
            onChange={(e) => {
              commentRef.current = e.target;
              setNewComment(e.target.value);
              updateCommentMention(e.target.value, e.target.selectionStart ?? e.target.value.length);
            }}
            onKeyDown={handleCommentKeyDown}
            className="bg-secondary border-border min-h-[100px] mb-2"
            data-testid="comment-input"
          />
          {commentMentionOpen && (
            <MentionSuggestions
              items={commentMentionResults}
              loading={commentMentionLoading}
              activeIndex={commentMentionIndex}
              onSelect={handleCommentMentionSelect}
            />
          )}
        </div>
        <div className="flex justify-between items-center">
          <div className="flex gap-2 text-xs">
            <button
              onClick={() => setSortBy("best")}
              className={sortBy === "best" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}
              data-testid="comment-sort-best"
            >
              Best
            </button>
            <button
              onClick={() => setSortBy("top")}
              className={sortBy === "top" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}
              data-testid="comment-sort-top"
            >
              Top
            </button>
            <button
              onClick={() => setSortBy("new")}
              className={sortBy === "new" ? "text-coral font-medium" : "text-muted-foreground hover:text-foreground"}
              data-testid="comment-sort-new"
            >
              New
            </button>
          </div>
          <Button
            onClick={handleSubmitComment}
            disabled={!newComment.trim() || isSubmitting}
            className="bg-coral hover:bg-coral/90 text-white"
            data-testid="comment-submit"
          >
            Comment
          </Button>
        </div>
      </div>

      {/* Comments list */}
      <div className="space-y-1">
        {sortedComments.map((comment) => (
          <SingleComment
            key={comment.id}
            comment={comment}
            postId={postId}
            onReplyCreated={handleReplyCreated}
          />
        ))}
      </div>

      {localComments.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          <p>No comments yet. Be the first to comment!</p>
        </div>
      )}
    </div>
  );
}
