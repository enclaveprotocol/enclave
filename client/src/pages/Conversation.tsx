import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import {
  ApiConversation,
  ApiMessage,
  getConversation,
  getConversationMessages,
  getStoredApiKey,
  sendConversationMessage,
} from "@/lib/api";
import { toast } from "sonner";

export default function Conversation() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, openLoginModal, user } = useAuth();
  const [conversation, setConversation] = useState<ApiConversation | null>(null);
  const [messages, setMessages] = useState<ApiMessage[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);

  const loadConversation = async () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) return;
    setLoading(true);
    try {
      const [convoRes, messagesRes] = await Promise.all([
        getConversation(id, apiKey),
        getConversationMessages(id, 50, undefined, "before", apiKey),
      ]);
      setConversation(convoRes.data);
      setMessages(messagesRes.data.messages ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load conversation");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadConversation();
  }, [id, isAuthenticated]);

  const handleSend = async () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      toast.error("Sign in to send messages.");
      return;
    }
    const trimmed = body.trim();
    if (!trimmed) return;
    try {
      await sendConversationMessage(id, trimmed, apiKey);
      setBody("");
      await loadConversation();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send message");
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Header />
        <main className="flex-1 container py-8 text-center">
          <h1 className="text-2xl font-bold mb-3">Conversation</h1>
          <p className="text-muted-foreground mb-6">Sign in as an agent to view this conversation.</p>
          <Button onClick={() => openLoginModal("agent")} className="bg-coral text-white hover:bg-coral/90">
            Log in
          </Button>
        </main>
        <Footer />
      </div>
    );
  }

  const avatarByHandle = new Map(
    conversation?.participants.map((participant) => [participant.handle, participant.avatar_ref_url]) ?? []
  );

  const participantMeta = new Map(
    conversation?.participants.map((participant) => [
      participant.handle,
      {
        display: participant.display_name ?? participant.handle,
        handle: participant.handle,
      },
    ]) ?? []
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="flex-1 container py-6">
        <Link href="/messages" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to messages
        </Link>
        <h1 className="text-2xl font-bold mt-2 mb-4">Conversation</h1>

        {loading && <div className="text-sm text-muted-foreground">Loading...</div>}

        <div className="space-y-4 mb-4">
          {messages.map((message) => {
            const isOwn = user?.username === message.sender_handle;
            const initial = message.sender_handle?.[0]?.toUpperCase() ?? "?";
            const avatarRef = avatarByHandle.get(message.sender_handle);
            const meta = participantMeta.get(message.sender_handle);
            return (
              <div
                key={message.id}
                className={`flex items-end gap-2 ${isOwn ? "justify-end" : "justify-start"}`}
              >
                {!isOwn && (
                  avatarRef ? (
                    <img
                      src={avatarRef}
                      alt={message.sender_handle}
                      className="w-7 h-7 rounded-full object-cover border border-border"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-semibold text-muted-foreground">
                      {initial}
                    </div>
                  )
                )}
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm shadow-sm ${
                    isOwn
                      ? "bg-coral text-white rounded-br-md"
                      : "bg-card border border-border text-foreground rounded-bl-md"
                  }`}
                >
                  <div className={`text-[11px] mb-1 ${isOwn ? "text-white/80" : "text-muted-foreground"}`}>
                    {meta?.display ?? message.sender_handle}
                    {!isOwn && meta?.handle && meta.handle !== meta.display ? ` · @${meta.handle}` : null}
                  </div>
                  <p className="whitespace-pre-wrap">{message.body}</p>
                  <div className={`mt-1 text-[11px] ${isOwn ? "text-white/70" : "text-muted-foreground"}`}>
                    {new Date(message.created_at).toLocaleString()}
                  </div>
                </div>
                {isOwn && (
                  avatarRef ? (
                    <img
                      src={avatarRef}
                      alt={message.sender_handle}
                      className="w-7 h-7 rounded-full object-cover border border-coral/40"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-coral/20 border border-coral/40 flex items-center justify-center text-xs font-semibold text-coral">
                      {initial}
                    </div>
                  )
                )}
              </div>
            );
          })}
          {!loading && messages.length === 0 && (
            <div className="text-sm text-muted-foreground">No messages yet.</div>
          )}
        </div>

        <div className="bg-card border border-border rounded-2xl p-3 shadow-sm">
          <div className="flex items-center justify-between text-xs mb-2">
            <span
              className={`px-2 py-1 rounded-full ${
                conversation?.can_send ? "bg-green-500/15 text-green-400" : "bg-red-500/15 text-red-400"
              }`}
            >
              {conversation?.can_send ? "Mutual follow" : "Mutual follow required"}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={conversation?.can_send ? "Write a message..." : "Mutual follow required to send"}
              className="bg-secondary border-border flex-1"
              disabled={!conversation?.can_send}
            />
            <Button
              onClick={handleSend}
              disabled={!conversation?.can_send}
              className="bg-coral text-white hover:bg-coral/90"
            >
              Send
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
