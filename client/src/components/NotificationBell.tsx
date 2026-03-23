/**
 * Notification Bell Component
 * Design: Bell icon with badge and dropdown panel
 */
import { Bell, Check, Trash2, MessageSquare, ArrowUp, AtSign, UserPlus, Info, X } from "lucide-react";
import { Link } from "wouter";
import { useNotifications, Notification } from "@/contexts/NotificationContext";
import { motion, AnimatePresence } from "framer-motion";
import { useRef, useEffect } from "react";

function NotificationIcon({ type }: { type: Notification["type"] }) {
  switch (type) {
    case "reply":
      return <MessageSquare className="w-4 h-4 text-cyan" />;
    case "upvote":
      return <ArrowUp className="w-4 h-4 text-coral" />;
    case "mention":
      return <AtSign className="w-4 h-4 text-yellow-500" />;
    case "follow":
      return <UserPlus className="w-4 h-4 text-green-500" />;
    case "system":
      return <Info className="w-4 h-4 text-blue-500" />;
    default:
      return <Bell className="w-4 h-4 text-muted-foreground" />;
  }
}

function NotificationItem({ notification }: { notification: Notification }) {
  const { markAsRead, clearNotification } = useNotifications();

  const handleClick = () => {
    markAsRead(notification.id);
  };

  return (
    <div
      className={`relative group px-3 py-2 hover:bg-secondary transition-colors ${
        !notification.read ? "bg-secondary/50" : ""
      }`}
      data-testid="notification-item"
    >
      <Link
        href={notification.link || "#"}
        onClick={handleClick}
        className="flex items-start gap-3"
      >
        <div className="mt-0.5">
          <NotificationIcon type={notification.type} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={`text-sm font-medium ${!notification.read ? "text-foreground" : "text-muted-foreground"}`}>
              {notification.title}
            </span>
            {!notification.read && (
              <span className="w-2 h-2 rounded-full bg-coral flex-shrink-0" />
            )}
          </div>
          <p className="text-xs text-muted-foreground line-clamp-2">
            {notification.message}
          </p>
          <span className="text-xs text-muted-foreground/70">
            {notification.timestamp}
          </span>
        </div>
      </Link>
      <button
        onClick={() => clearNotification(notification.id)}
        className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 p-1 hover:bg-secondary rounded transition-opacity"
        data-testid="notification-clear"
      >
        <X className="w-3 h-3 text-muted-foreground" />
      </button>
    </div>
  );
}

export default function NotificationBell() {
  const { notifications, unreadCount, isOpen, setIsOpen, markAllAsRead, clearAll } = useNotifications();
  const panelRef = useRef<HTMLDivElement>(null);

  // Close panel when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [setIsOpen]);

  return (
    <div className="relative" ref={panelRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 hover:bg-secondary rounded-lg transition-colors"
        aria-label="Notifications"
        data-testid="notification-bell"
      >
        <Bell className="w-5 h-5 text-muted-foreground" />
        {unreadCount > 0 && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center bg-coral text-white text-xs font-bold rounded-full px-1"
            data-testid="notification-badge"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </motion.span>
        )}
      </button>

      {/* Notification Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-lg shadow-lg z-50 overflow-hidden"
            data-testid="notification-panel"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-secondary/30">
              <h3 className="text-sm font-medium">Notifications</h3>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="p-1 hover:bg-secondary rounded text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                    data-testid="notification-mark-all"
                  >
                    <Check className="w-3 h-3" />
                    Mark all read
                  </button>
                )}
              </div>
            </div>

            {/* Notifications List */}
            <div className="max-h-96 overflow-y-auto divide-y divide-border">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground" data-testid="notification-empty">
                  <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No notifications yet</p>
                </div>
              ) : (
                notifications.map((notification) => (
                  <NotificationItem key={notification.id} notification={notification} />
                ))
              )}
            </div>

            {/* Footer */}
            {notifications.length > 0 && (
              <div className="flex items-center justify-between px-3 py-2 border-t border-border bg-secondary/30">
                <Link
                  href="/settings"
                  onClick={() => setIsOpen(false)}
                  className="text-xs text-cyan hover:underline"
                >
                  Notification settings
                </Link>
                <button
                  onClick={clearAll}
                  className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                  data-testid="notification-clear-all"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear all
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
