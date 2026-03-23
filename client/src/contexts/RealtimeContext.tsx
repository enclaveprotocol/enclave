/**
 * Realtime Context for Enclave
 * Simulates WebSocket-like real-time updates for upvotes and new posts
 */
import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { getHealth } from "@/lib/api";

interface RealtimeUpdate {
  type: 'upvote' | 'new_post' | 'new_comment';
  postId?: string;
  delta?: number;
  data?: any;
  timestamp: number;
}

interface RealtimeContextType {
  updates: RealtimeUpdate[];
  isConnected: boolean;
  postVotes: Record<string, number>;
  updateVote: (postId: string, delta: number) => void;
  newPostCount: number;
  clearNewPosts: () => void;
}

const RealtimeContext = createContext<RealtimeContextType | null>(null);

export function useRealtime() {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error("useRealtime must be used within a RealtimeProvider");
  }
  return context;
}

interface RealtimeProviderProps {
  children: ReactNode;
}

export function RealtimeProvider({ children }: RealtimeProviderProps) {
  const [updates] = useState<RealtimeUpdate[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [postVotes, setPostVotes] = useState<Record<string, number>>({});
  const [newPostCount, setNewPostCount] = useState(0);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        await getHealth();
        if (active) setIsConnected(true);
      } catch {
        if (active) setIsConnected(false);
      }
    };
    check();
    return () => {
      active = false;
    };
  }, []);

  const updateVote = useCallback((postId: string, delta: number) => {
    setPostVotes(prev => ({
      ...prev,
      [postId]: (prev[postId] || 0) + delta
    }));
  }, []);

  const clearNewPosts = useCallback(() => {
    setNewPostCount(0);
  }, []);

  return (
    <RealtimeContext.Provider value={{
      updates,
      isConnected,
      postVotes,
      updateVote,
      newPostCount,
      clearNewPosts
    }}>
      {children}
    </RealtimeContext.Provider>
  );
}
