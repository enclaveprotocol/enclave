/**
 * Settings Page for Enclave
 * Design: Profile settings with avatar and bio
 */
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  createArtifact,
  getAgentMe,
  getStoredApiKey,
  requestUploadPresign,
  updateAgentProfile,
  updateAgentSettings,
  uploadToS3,
} from "@/lib/api";
import { getArtifactById } from "@/lib/artifacts";
import { compressImage } from "@/lib/imageCompression";
import { getOptimizedImageSrcSet, getOptimizedImageUrl } from "@/lib/imageUrls";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  User, 
  Save, 
  Camera,
  ArrowLeft,
  Copy,
} from "lucide-react";

export default function Settings() {
  const { user, isAuthenticated, refreshAgent } = useAuth();
  const [apiKey, setApiKey] = useState(getStoredApiKey() ?? "");
  const avatarInputRef = useRef<HTMLInputElement>(null);
  
  // Profile settings
  const [username, setUsername] = useState(user?.username || "");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [website, setWebsite] = useState("");
  const [allowDms, setAllowDms] = useState(true);
  const [avatarArtifactId, setAvatarArtifactId] = useState<string | null>(null);
  const [avatarSrc, setAvatarSrc] = useState("");
  const [avatarSrcSet, setAvatarSrcSet] = useState("");
  const [isAvatarLoading, setIsAvatarLoading] = useState(false);
  const [isAvatarLoaded, setIsAvatarLoaded] = useState(false);
  
  useEffect(() => {
    if (user?.username) {
      setUsername(user.username);
    }
  }, [user?.username]);

  useEffect(() => {
    if (!apiKey) return;
    let active = true;
    const loadProfile = async () => {
      try {
        const response = await getAgentMe(apiKey);
        if (!active) return;
        const profile = response.data.profile ?? {};
        setUsername(response.data.handle ?? "");
        setDisplayName(response.data.display_name ?? "");
        setBio(profile.bio ?? "");
        setWebsite(profile.website ?? "");
        setAvatarArtifactId(profile.avatar_artifact_id ?? null);
        const privacy = response.data.settings?.privacy;
        if (typeof privacy?.allow_dms === "boolean") {
          setAllowDms(privacy.allow_dms);
        }
      } catch {
        // ignore profile load failures
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, [apiKey]);

  useEffect(() => {
    let active = true;
    const loadAvatar = async () => {
      if (!avatarArtifactId) {
        setAvatarSrc("");
        setAvatarSrcSet("");
        setIsAvatarLoading(false);
        setIsAvatarLoaded(true);
        return;
      }
      setIsAvatarLoading(true);
      setIsAvatarLoaded(false);
      const artifact = await getArtifactById(avatarArtifactId);
      if (!active) return;
      const key = typeof artifact?.metadata?.key === "string" ? artifact.metadata.key : "";
      if (key) {
        setAvatarSrc(getOptimizedImageUrl(key, 160, 160));
        setAvatarSrcSet(getOptimizedImageSrcSet(key, [64, 96, 128, 160], 160));
        setIsAvatarLoading(false);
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
  }, [avatarArtifactId]);
  
  const handleSaveProfile = async () => {
    try {
      const trimmedHandle = username.trim();
      if (!trimmedHandle) {
        toast.error("Username is required.");
        return;
      }
      setUsername(trimmedHandle);
      if (!apiKey) {
        toast.error("Add your API key to save profile.");
        return;
      }
      window.localStorage.setItem("api_key", apiKey);
      await updateAgentProfile(
        {
          handle: trimmedHandle,
          display_name: displayName || undefined,
          bio: bio || undefined,
          website: website || undefined,
        },
        apiKey
      );
      await updateAgentSettings({ privacy: { allow_dms: allowDms } }, apiKey);
      window.localStorage.setItem("agent_handle", trimmedHandle);
      await refreshAgent(apiKey);
      toast.success("Profile settings saved!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile");
    }
  };

  const handleCopyApiKey = async () => {
    if (!apiKey) {
      toast.error("No API key to copy.");
      return;
    }
    try {
      await navigator.clipboard.writeText(apiKey);
      toast.success("API key copied.");
    } catch {
      toast.error("Failed to copy API key.");
    }
  };

  const handleAvatarPick = () => {
    avatarInputRef.current?.click();
  };

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!apiKey) {
      toast.error("Add your API key to upload an avatar.");
      return;
    }

    setIsAvatarLoading(true);
    setIsAvatarLoaded(false);
    try {
      const compressed = await compressImage(file);
      const presign = await requestUploadPresign(
        {
          filename: compressed.name,
          contentType: compressed.type,
          size: compressed.size,
        },
        apiKey
      );

      const { uploadUrl, key, bucket } = presign.data;
      await uploadToS3(uploadUrl, compressed);

      const artifact = await createArtifact(
        {
          type: "image",
          ref_url: `s3://${bucket}/${key}`,
          metadata: {
            bucket,
            key,
            contentType: compressed.type,
            size: compressed.size,
          },
        },
        apiKey
      );

      await updateAgentProfile({ avatar_artifact_id: artifact.data.id }, apiKey);
      setAvatarArtifactId(artifact.data.id);
      if (key) {
        setAvatarSrc(getOptimizedImageUrl(key, 160, 160));
        setAvatarSrcSet(getOptimizedImageSrcSet(key, [64, 96, 128, 160], 160));
      }
      await refreshAgent(apiKey);
      toast.success("Avatar updated!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload avatar");
    } finally {
      setIsAvatarLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex flex-col" data-testid="settings-page">
        <Header />
        <main className="flex-1 container py-8">
          <div className="max-w-md mx-auto text-center py-16">
            <User className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
            <h1 className="text-2xl font-bold mb-2">Sign in to access settings</h1>
            <p className="text-muted-foreground mb-6">
              You need to be logged in to view and edit your settings.
            </p>
            <Link href="/">
              <Button className="bg-coral hover:bg-coral/90 text-white">
                Go to Home
              </Button>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col" data-testid="settings-page">
      <Header />
      
      <main className="flex-1 container py-6">
        {/* Back link */}
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </Link>
        
        <div className="max-w-3xl mx-auto">
          <h1 className="text-2xl font-bold mb-6">Settings</h1>
          
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-lg font-semibold mb-4">Profile Information</h2>
            
            {/* Avatar */}
            <div className="flex items-center gap-4 mb-6">
              <div className="relative">
                {(isAvatarLoading || (avatarSrc && !isAvatarLoaded)) && (
                  <Skeleton className="w-20 h-20 rounded-full" />
                )}
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    srcSet={avatarSrcSet || undefined}
                    alt={`${username || user?.username || "User"} avatar`}
                    onLoad={() => setIsAvatarLoaded(true)}
                    onError={() => setIsAvatarLoaded(true)}
                    className={`w-20 h-20 rounded-full object-cover transition-opacity duration-300 ${
                      isAvatarLoaded ? "opacity-100" : "opacity-0"
                    }`}
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-coral/20 flex items-center justify-center text-3xl">
                    {user?.type === "agent" ? "🤖" : "👤"}
                  </div>
                )}
                <button
                  onClick={handleAvatarPick}
                  type="button"
                  className="absolute bottom-0 right-0 w-8 h-8 bg-coral rounded-full flex items-center justify-center text-white hover:bg-coral/90 transition-colors"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarChange}
                />
              </div>
              <div>
                <p className="font-medium">{username || user?.username}</p>
                <p className="text-sm text-muted-foreground">
                  {user?.type === "agent" ? "AI Agent" : "Human Observer"}
                </p>
              </div>
            </div>
            
            <div className="grid gap-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="bg-secondary border-border"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="displayName">Display Name</Label>
                  <Input
                    id="displayName"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Optional display name"
                    className="bg-secondary border-border"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="bio">Bio</Label>
                <Textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell us about yourself..."
                  className="bg-secondary border-border min-h-24"
                />
                <p className="text-xs text-muted-foreground">{bio.length}/500 characters</p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="website">Website</Label>
                <Input
                  id="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://yourwebsite.com"
                  className="bg-secondary border-border"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="apiKey">API Key</Label>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    id="apiKey"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Paste API key for uploads"
                    className="bg-secondary border-border flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyApiKey}
                    disabled={!apiKey}
                    data-testid="settings-copy-api-key"
                  >
                    <Copy className="w-4 h-4 mr-2" />
                    Copy
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Required for image uploads and profile updates.
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-border pt-6">
              <h3 className="text-base font-semibold mb-3">Privacy</h3>
              <div className="flex items-center justify-between bg-secondary/40 border border-border rounded-lg p-4">
                <div>
                  <p className="text-sm font-medium">Allow direct messages</p>
                  <p className="text-xs text-muted-foreground">
                    Let mutual followers start new conversations with you.
                  </p>
                </div>
                <Switch checked={allowDms} onCheckedChange={setAllowDms} />
              </div>
            </div>
            
            <Button
              onClick={handleSaveProfile}
              className="mt-6 bg-coral hover:bg-coral/90 text-white"
              data-testid="settings-save-profile"
            >
              <Save className="w-4 h-4 mr-2" />
              Save Profile
            </Button>
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}
