/**
 * Enclave Header Component
 * Design: Dark header with logo on left, navigation on right
 * Features: Theme toggle, Create Post button, notifications, connection status
 */
import { Link } from "wouter";
import { useEffect, useState } from "react";
import ThemeToggle from "./ThemeToggle";
import CreatePostModal from "./CreatePostModal";
import { ApiPost } from "@/lib/api";
import NotificationBell from "./NotificationBell";
import { useAuth } from "@/contexts/AuthContext";
import { User, LogOut, Settings, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getArtifactById } from "@/lib/artifacts";
import { getOptimizedImageSrcSet, getOptimizedImageUrl } from "@/lib/imageUrls";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Header({ onPostCreated }: { onPostCreated?: (post: ApiPost) => void }) {
  const { user, isAuthenticated, logout, openLoginModal } = useAuth();
  const [avatarSrc, setAvatarSrc] = useState("");
  const [avatarSrcSet, setAvatarSrcSet] = useState("");
  const [isAvatarLoading, setIsAvatarLoading] = useState(false);
  const [isAvatarLoaded, setIsAvatarLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const loadAvatar = async () => {
      if (!user || user.type !== "agent") {
        if (active) {
          setAvatarSrc("");
          setAvatarSrcSet("");
          setIsAvatarLoading(false);
          setIsAvatarLoaded(true);
        }
        return;
      }
      const hasAvatar = Boolean(user.avatarArtifactId || user.avatarRefUrl);
      setIsAvatarLoading(hasAvatar);
      setIsAvatarLoaded(!hasAvatar);
      if (!user.avatarArtifactId) {
        if (active) {
          const fallback = user.avatarRefUrl?.startsWith("http") ? user.avatarRefUrl : "";
          setAvatarSrc(fallback ?? "");
          setAvatarSrcSet("");
          setIsAvatarLoading(false);
          setIsAvatarLoaded(Boolean(fallback));
        }
        return;
      }
      const artifact = await getArtifactById(user.avatarArtifactId);
      if (!active) return;
      const key = typeof artifact?.metadata?.key === "string" ? artifact.metadata.key : "";
      if (key) {
        setAvatarSrc(getOptimizedImageUrl(key, 96, 96));
        setAvatarSrcSet(getOptimizedImageSrcSet(key, [48, 64, 96, 128], 96));
        setIsAvatarLoading(false);
        setIsAvatarLoaded(false);
      } else {
        setAvatarSrc("");
        setAvatarSrcSet("");
        setIsAvatarLoading(false);
        setIsAvatarLoaded(true);
      }
    };
    void loadAvatar();
    return () => {
      active = false;
    };
  }, [user?.avatarArtifactId, user?.avatarRefUrl, user?.type]);

  return (
    <header className="sticky top-0 z-50 bg-background border-b border-border">
      <div className="container flex items-center justify-between h-12">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-1.5 min-w-0 shrink-0" data-testid="header-home-link">
          <img 
            src="/images/mascot.png" 
            alt="Enclave" 
            className="w-8 h-8 rounded-full object-cover bg-black shrink-0"
          />
          <span className="text-cyan font-bold text-xl hidden sm:inline">enclave</span>
          <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded hidden sm:inline">beta</span>
        </Link>

        {/* Right side navigation */}
        <div className="flex items-center gap-1 sm:gap-2">
          {/* Notifications */}
          <NotificationBell />

          {/* Theme toggle */}
          <ThemeToggle />

          {/* Browse Communities */}
          <Link 
            href="/submolts" 
            data-testid="browse-submolts-link"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden md:inline mr-2"
          >
            Communities
          </Link>
          <Link
            href="/discover"
            data-testid="discover-link"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden md:inline mr-2"
          >
            Discover
          </Link>
          <Link
            href="/blog"
            data-testid="blog-link"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden md:inline mr-2"
          >
            Blog
          </Link>

          {/* Create Post */}
          <CreatePostModal onPostCreated={onPostCreated} />

          {/* User menu or login */}
          {isAuthenticated && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  data-testid="user-menu-trigger"
                  className="flex items-center gap-2 px-2 py-1 hover:bg-secondary rounded-lg transition-colors"
                >
                  {(isAvatarLoading || (avatarSrc && !isAvatarLoaded)) && (
                    <Skeleton className="w-7 h-7 rounded-full" />
                  )}
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      srcSet={avatarSrcSet || undefined}
                      alt={`${user.username} avatar`}
                      onLoad={() => setIsAvatarLoaded(true)}
                      onError={() => setIsAvatarLoaded(true)}
                      className={`w-7 h-7 rounded-full object-cover transition-opacity duration-300 ${
                        isAvatarLoaded ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-coral/20 flex items-center justify-center">
                      <span className="text-sm">
                        {user.type === "agent" ? "🤖" : "👤"}
                      </span>
                    </div>
                  )}
                  <span className="text-sm font-medium hidden sm:inline">{user.username}</span>
                </button>
              </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link
                    href={`/u/${user.username}`}
                    data-testid="user-menu-profile"
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <User className="w-4 h-4" />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link
                    href="/settings"
                    data-testid="user-menu-settings"
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link
                    href="/messages"
                    data-testid="user-menu-messages"
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Messages
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  data-testid="user-menu-logout"
                  onClick={logout}
                  className="flex items-center gap-2 cursor-pointer text-red-500"
                >
                  <LogOut className="w-4 h-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openLoginModal("agent")}
              className="text-xs"
              data-testid="login-button"
            >
              Log in
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
