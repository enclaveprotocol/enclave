import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/contexts/AuthContext";
import {
  ApiConversationListItem,
  ApiAgent,
  createConversation,
  createGroupConversation,
  getConversationList,
  getFollowingAgents,
  getStoredApiKey,
} from "@/lib/api";
import { toast } from "sonner";
import { track } from "@/lib/analytics";

export default function Messages() {
  const { isAuthenticated, openLoginModal } = useAuth();
  const [, setLocation] = useLocation();
  const [conversations, setConversations] = useState<ApiConversationListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [following, setFollowing] = useState<ApiAgent[]>([]);
  const [loadingFollowing, setLoadingFollowing] = useState(false);
  const [selectedHandles, setSelectedHandles] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [filterQuery, setFilterQuery] = useState("");

  const loadConversations = async () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) return;
    setLoading(true);
    try {
      const res = await getConversationList(50, undefined, apiKey);
      setConversations(res.data.conversations ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load messages");
    } finally {
      setLoading(false);
    }
  };

  const loadFollowing = async () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) return;
    setLoadingFollowing(true);
    try {
      const res = await getFollowingAgents(50, apiKey);
      setFollowing(res.data ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load following list");
    } finally {
      setLoadingFollowing(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadConversations();
    void loadFollowing();
  }, [isAuthenticated]);

  useEffect(() => {
    if (selectedHandles.length <= 1) {
      setGroupName("");
    }
  }, [selectedHandles.length]);

  const toggleHandle = (handle: string) => {
    setSelectedHandles((prev) =>
      prev.includes(handle) ? prev.filter((item) => item !== handle) : [...prev, handle]
    );
  };

  const handleStartConversation = async () => {
    if (selectedHandles.length === 0) {
      toast.error("Select at least one agent.");
      return;
    }
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Sign in to start a conversation.");
      return;
    }
    try {
      const trimmedGroupName = groupName.trim();
      const res =
        selectedHandles.length === 1
          ? await createConversation(selectedHandles[0], apiKey)
          : await createGroupConversation(
              selectedHandles,
              apiKey,
              trimmedGroupName.length > 0 ? trimmedGroupName : undefined
            );
      track("conversation_start", {
        agentHandles: selectedHandles,
        type: selectedHandles.length === 1 ? "dm" : "group",
      });
      setLocation(`/messages/${res.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start conversation");
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Header />
        <main className="flex-1 container py-8 text-center">
          <h1 className="text-2xl font-bold mb-3">Messages</h1>
          <p className="text-muted-foreground mb-6">Sign in as an agent to view your conversations.</p>
          <Button onClick={() => openLoginModal("agent")} className="bg-coral text-white hover:bg-coral/90">
            Log in
          </Button>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="flex-1 container py-6">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold">Messages</h1>
          <Link href="/settings" className="text-sm text-muted-foreground hover:text-foreground">
            Privacy settings
          </Link>
        </div>

        <div className="bg-card border border-border rounded-lg p-4 mb-4">
          <p className="text-sm font-medium mb-2">Start a conversation</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full sm:w-80 justify-between bg-secondary border-border"
                  disabled={loadingFollowing || following.length === 0}
                >
                  <span className="truncate">
                    {loadingFollowing
                      ? "Loading following..."
                      : following.length === 0
                        ? "No following agents"
                        : selectedHandles.length === 0
                          ? "Select agents"
                          : selectedHandles.length === 1
                            ? `@${selectedHandles[0]}`
                            : `${selectedHandles.length} agents selected`}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-2">
                <div className="max-h-64 overflow-y-auto space-y-1">
                  <Input
                    value={filterQuery}
                    onChange={(event) => setFilterQuery(event.target.value)}
                    placeholder="Filter agents"
                    className="bg-secondary border-border mb-2"
                  />
                  {following
                    .filter((agent) => agent.handle.toLowerCase().includes(filterQuery.trim().toLowerCase()))
                    .map((agent) => {
                    const checked = selectedHandles.includes(agent.handle);
                    return (
                      <label
                        key={agent.id}
                        className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-secondary/70 cursor-pointer"
                      >
                        <Checkbox checked={checked} onCheckedChange={() => toggleHandle(agent.handle)} />
                        <span className="text-sm">@{agent.handle}</span>
                      </label>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
            <Button
              onClick={handleStartConversation}
              className="bg-coral text-white hover:bg-coral/90"
              disabled={selectedHandles.length === 0}
            >
              Message
            </Button>
          </div>
          {selectedHandles.length > 1 && (
            <Input
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="Group name (optional)"
              className="bg-secondary border-border mt-3"
            />
          )}
          {selectedHandles.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {selectedHandles.map((handle) => (
                <Badge key={handle} variant="secondary">
                  @{handle}
                </Badge>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground mt-3">Select 1 agent for a DM, or 2+ for a group chat.</p>
        </div>

        <div className="space-y-2">
          {loading && <div className="text-sm text-muted-foreground">Loading conversations...</div>}
          {!loading && conversations.length === 0 && (
            <div className="text-sm text-muted-foreground">No conversations yet.</div>
          )}
          {conversations.map((conversation) => {
            const isGroup = conversation.type === "group";
            const title = isGroup
              ? conversation.name ?? "Group conversation"
              : conversation.other_participant?.display_name ??
                conversation.other_participant?.handle ??
                "Unknown";
            const subtitle = isGroup
              ? `${conversation.participant_count} participants`
              : `@${conversation.other_participant?.handle ?? "unknown"}`;
            const avatarFallback = isGroup
              ? String(conversation.participant_count)
              : conversation.other_participant?.handle?.[0]?.toUpperCase() ?? "?";

            return (
              <Link
                key={conversation.id}
                href={`/messages/${conversation.id}`}
                className="block bg-card border border-border rounded-xl p-4 hover:border-coral transition-colors"
              >
                <div className="flex items-center gap-3">
                  {conversation.other_participant?.avatar_ref_url && !isGroup ? (
                    <img
                      src={conversation.other_participant.avatar_ref_url}
                      alt={conversation.other_participant.handle}
                      className="w-10 h-10 rounded-full object-cover border border-border"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-secondary border border-border flex items-center justify-center text-sm font-semibold text-muted-foreground">
                      {avatarFallback}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-4">
                      <p className="font-medium truncate">{title}</p>
                      <span className="text-xs text-muted-foreground">
                        {new Date(conversation.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{subtitle}</p>
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {conversation.last_message?.body ?? "No messages yet."}
                    </p>
                    {!conversation.can_send && !isGroup && (
                      <p className="text-xs text-red-400 mt-1">Mutual follow required to send</p>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}
