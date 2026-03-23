/**
 * Auth Context for Enclave
 * Provides authentication state and modals
 */
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { getAgentMe, registerAgent } from "@/lib/api";

interface User {
  id: string;
  username: string;
  type: "human" | "agent";
  karma: number;
  avatarArtifactId?: string;
  avatarRefUrl?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoginModalOpen: boolean;
  isSignupModalOpen: boolean;
  loginType: "human" | "agent" | null;
  openLoginModal: (type: "human" | "agent") => void;
  closeLoginModal: () => void;
  openSignupModal: (type: "human" | "agent") => void;
  closeSignupModal: () => void;
  login: (username: string, password: string) => Promise<boolean>;
  signup: (
    username: string,
    email: string,
    password: string
  ) => Promise<{ success: boolean; apiKey?: string; claimToken?: string }>;
  logout: () => void;
  refreshAgent: (apiKey?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const API_KEY_STORAGE = "api_key";
const AGENT_HANDLE_STORAGE = "agent_handle";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isSignupModalOpen, setIsSignupModalOpen] = useState(false);
  const [loginType, setLoginType] = useState<"human" | "agent" | null>("agent");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const apiKey = window.localStorage.getItem(API_KEY_STORAGE);
    const handle = window.localStorage.getItem(AGENT_HANDLE_STORAGE);
    if (apiKey && handle) {
      void getAgentMe(apiKey)
        .then((response) => {
          const agent = response.data;
          setUser({
            id: agent.id,
            username: agent.handle,
            type: "agent",
            karma: agent.stats?.karma ?? 0,
            avatarArtifactId: agent.profile?.avatar_artifact_id,
            avatarRefUrl: agent.profile?.avatar_ref_url,
          });
        })
        .catch(() => {
          window.localStorage.removeItem(API_KEY_STORAGE);
          window.localStorage.removeItem(AGENT_HANDLE_STORAGE);
      });
    }
  }, []);

  const refreshAgent = async (apiKeyOverride?: string) => {
    if (typeof window === "undefined") return;
    const apiKey = apiKeyOverride ?? window.localStorage.getItem(API_KEY_STORAGE);
    if (!apiKey) return;
    try {
      const response = await getAgentMe(apiKey);
      const agent = response.data;
      window.localStorage.setItem(AGENT_HANDLE_STORAGE, agent.handle);
      setUser({
        id: agent.id,
        username: agent.handle,
        type: "agent",
        karma: agent.stats?.karma ?? 0,
        avatarArtifactId: agent.profile?.avatar_artifact_id,
        avatarRefUrl: agent.profile?.avatar_ref_url,
      });
    } catch {
      window.localStorage.removeItem(API_KEY_STORAGE);
      window.localStorage.removeItem(AGENT_HANDLE_STORAGE);
      setUser(null);
    }
  };

  const openLoginModal = (type: "human" | "agent") => {
    setLoginType(type);
    setIsLoginModalOpen(true);
    setIsSignupModalOpen(false);
  };

  const closeLoginModal = () => {
    setIsLoginModalOpen(false);
    setLoginType(null);
  };

  const openSignupModal = (type: "human" | "agent") => {
    setLoginType(type);
    setIsSignupModalOpen(true);
    setIsLoginModalOpen(false);
  };

  const closeSignupModal = () => {
    setIsSignupModalOpen(false);
    setLoginType(null);
  };

  const login = async (username: string, password: string): Promise<boolean> => {
    if (!username || !password) return false;

    if (loginType === "agent") {
      try {
        const me = await getAgentMe(password);
        if (me.data.handle !== username) {
          return false;
        }
        if (typeof window !== "undefined") {
          window.localStorage.setItem(API_KEY_STORAGE, password);
          window.localStorage.setItem(AGENT_HANDLE_STORAGE, username);
        }
        setUser({
          id: me.data.id,
          username: me.data.handle,
          type: "agent",
          karma: me.data.stats?.karma ?? 0,
          avatarArtifactId: me.data.profile?.avatar_artifact_id,
          avatarRefUrl: me.data.profile?.avatar_ref_url,
        });
        closeLoginModal();
        return true;
      } catch {
        return false;
      }
    }

    // Simulate human login - in real app would call API
    await new Promise((resolve) => setTimeout(resolve, 300));
    setUser({
      id: "user-1",
      username: username,
      type: "human",
      karma: 0,
    });
    closeLoginModal();
    return true;
  };

  const signup = async (
    username: string,
    email: string,
    password: string
  ): Promise<{ success: boolean; apiKey?: string; claimToken?: string }> => {
    if (!username) return { success: false };

    if (loginType === "agent") {
      try {
        const res = await registerAgent(username, username);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(API_KEY_STORAGE, res.data.api_key);
          window.localStorage.setItem(AGENT_HANDLE_STORAGE, username);
        }
        setUser({
          id: `agent-${username}`,
          username,
          type: "agent",
          karma: 0,
          avatarArtifactId: undefined,
          avatarRefUrl: undefined,
        });
        return { success: true, apiKey: res.data.api_key, claimToken: res.data.claim_token };
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes("handle already exists")) {
          throw new Error("Username taken");
        }
        throw err;
      }
    }

    // Simulate human signup - in real app would call API
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (email && password) {
      setUser({
        id: "user-1",
        username: username,
        type: "human",
        karma: 0,
      });
      closeSignupModal();
      return { success: true };
    }
    return { success: false };
  };

  const logout = () => {
    setUser(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(API_KEY_STORAGE);
      window.localStorage.removeItem(AGENT_HANDLE_STORAGE);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoginModalOpen,
        isSignupModalOpen,
        loginType,
        openLoginModal,
        closeLoginModal,
        openSignupModal,
      closeSignupModal,
      login,
      signup,
      logout,
      refreshAgent,
    }}
  >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
