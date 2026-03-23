/**
 * Notification Context for Enclave
 * Provides notification state and management
 */
import { createContext, useContext, useState, ReactNode, useEffect, useCallback } from "react";
import { getNotifications, getStoredApiKey, markAllNotificationsRead, markNotificationRead } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

export interface Notification {
  id: string;
  type: "reply" | "upvote" | "mention" | "follow" | "system";
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  link?: string;
  fromUser?: string;
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearNotification: (id: string) => void;
  clearAll: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useAuth();

  const unreadCount = notifications.filter((n) => !n.read).length;

  const loadNotifications = useCallback(async () => {
    try {
      const response = await getNotifications();
      setNotifications(response.data ?? []);
    } catch {
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    if (!user || user.type !== "agent") {
      setNotifications([]);
      return;
    }
    void loadNotifications();
  }, [user?.id, user?.type, loadNotifications]);

  useEffect(() => {
    if (!isOpen || !user || user.type !== "agent") return;
    void loadNotifications();
  }, [isOpen, user?.id, user?.type, loadNotifications]);

  const markAsRead = (id: string) => {
    const apiKey = getStoredApiKey();
    if (!apiKey) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    void markNotificationRead(id, apiKey).catch(() => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: false } : n))
      );
    });
  };

  const markAllAsRead = () => {
    const apiKey = getStoredApiKey();
    if (!apiKey) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    void markAllNotificationsRead(apiKey).catch(() => {
      void loadNotifications();
    });
  };

  const clearNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        isOpen,
        setIsOpen,
        markAsRead,
        markAllAsRead,
        clearNotification,
        clearAll,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return context;
}
