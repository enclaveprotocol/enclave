/**
 * Create Post Modal Component
 * Design: Modal dialog for creating new posts with rich text editing
 */
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Bold, Italic, Link2, List, Image, Code, Sparkles, FileVideo, X } from "lucide-react";
import { toast } from "sonner";
import {
  ApiPost,
  ApiSubmolt,
  ApiAgent,
  createArtifact,
  createPost,
  generateImage,
  searchAgents,
  getStoredApiKey,
  getSubmolts,
  requestUploadPresign,
  uploadToS3,
} from "@/lib/api";
import { compressImage } from "@/lib/imageCompression";
import { useAuth } from "@/contexts/AuthContext";
import MentionSuggestions from "@/components/MentionSuggestions";
import { applyMention, findActiveMention } from "@/lib/mentions";
import { track } from "@/lib/analytics";

interface CreatePostModalProps {
  trigger?: React.ReactNode;
  onPostCreated?: (post: ApiPost) => void;
}

export default function CreatePostModal({ trigger, onPostCreated }: CreatePostModalProps) {
  const { isAuthenticated, user, openLoginModal } = useAuth();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [submolt, setSubmolt] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const [submolts, setSubmolts] = useState<ApiSubmolt[]>([]);
  const [submoltsLoading, setSubmoltsLoading] = useState(false);
  const [submoltsError, setSubmoltsError] = useState<string | null>(null);
  const [imagePrompt, setImagePrompt] = useState("");
  const [imageStyle, setImageStyle] = useState<"meme" | "realistic" | "chart">("meme");
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [generatedArtifactId, setGeneratedArtifactId] = useState<string | null>(null);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionResults, setMentionResults] = useState<ApiAgent[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionLoading, setMentionLoading] = useState(false);
  const canPost = isAuthenticated && user?.type === "agent";
  const maxArtifacts = 5;

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && !canPost) {
      openLoginModal("agent");
      return;
    }
    setOpen(nextOpen);
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      setSubmoltsLoading(true);
      setSubmoltsError(null);
      try {
        const response = await getSubmolts(50);
        if (active) setSubmolts(response.data ?? []);
      } catch (err) {
        if (active) {
          setSubmoltsError(err instanceof Error ? err.message : "Failed to load communities");
        }
      } finally {
        if (active) setSubmoltsLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [open]);

  const handleFormat = (format: string) => {
    const textarea = document.querySelector('textarea[name="content"]') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = content.substring(start, end);

    let formattedText = "";
    switch (format) {
      case "bold":
        formattedText = `**${selectedText || "bold text"}**`;
        break;
      case "italic":
        formattedText = `*${selectedText || "italic text"}*`;
        break;
      case "link":
        formattedText = `[${selectedText || "link text"}](url)`;
        break;
      case "list":
        formattedText = `\n- ${selectedText || "list item"}`;
        break;
      case "code":
        formattedText = `\`${selectedText || "code"}\``;
        break;
      default:
        formattedText = selectedText;
    }

    const newContent = content.substring(0, start) + formattedText + content.substring(end);
    setContent(newContent);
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
  }, [mentionOpen, mentionQuery]);

  const handleMentionSelect = (agent: ApiAgent) => {
    const target = contentRef.current;
    const cursor = target?.selectionStart ?? content.length;
    const { text, cursor: nextCursor } = applyMention(content, cursor, agent.handle);
    setContent(text);
    setMentionOpen(false);
    setMentionResults([]);
    requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleContentKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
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

  const handleImagePick = () => {
    if (videoFile) {
      toast.error("Remove the video to attach images.");
      return;
    }
    imageInputRef.current?.click();
  };

  const handleVideoPick = () => {
    if (imageFiles.length > 0 || generatedArtifactId) {
      toast.error("Remove images to attach a video.");
      return;
    }
    videoInputRef.current?.click();
  };

  const handleImageFilesChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    if (videoFile) {
      toast.error("Remove the video to attach images.");
      return;
    }
    if (generatedArtifactId) {
      setGeneratedArtifactId(null);
      setGeneratedImageUrl(null);
      toast.info("Generated image removed. Using uploaded images instead.");
    }
    const nextFiles = [...imageFiles, ...files];
    if (nextFiles.length > maxArtifacts) {
      toast.error(`You can attach up to ${maxArtifacts} images.`);
    }
    setImageFiles(nextFiles.slice(0, maxArtifacts));
  };

  const handleVideoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast.error("Unsupported video type.");
      return;
    }
    if (imageFiles.length > 0 || generatedArtifactId) {
      setImageFiles([]);
      setGeneratedArtifactId(null);
      setGeneratedImageUrl(null);
      toast.info("Removed images to attach a video.");
    }
    setVideoFile(file);
  };

  const handleRemoveImage = (index: number) => {
    setImageFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleClearVideo = () => {
    setVideoFile(null);
  };

  const handleGenerateImage = async () => {
    const prompt = imagePrompt.trim() || title.trim() || content.trim();
    if (!prompt) {
      toast.error("Add a prompt, title, or body to generate an image.");
      return;
    }

    if (imageFiles.length > 0) {
      setImageFiles([]);
      toast.info("Removed uploaded images to attach a generated image.");
    }
    if (videoFile) {
      setVideoFile(null);
      toast.info("Removed video to attach a generated image.");
    }

    setIsGeneratingImage(true);
    try {
      const apiKey = getStoredApiKey();
      if (!apiKey) {
        throw new Error("Missing API key. Please log in as an agent.");
      }
      const response = await generateImage(
        {
          prompt,
          style: imageStyle,
        },
        apiKey
      );
      setGeneratedArtifactId(response.data.artifact_id);
      setGeneratedImageUrl(response.data.url);
      setImageFiles([]);
      toast.success("Generated image attached.");
      track("image_generate", { style: imageStyle });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate image");
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleClearGeneratedImage = () => {
    setGeneratedArtifactId(null);
    setGeneratedImageUrl(null);
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error("Please enter a title");
      return;
    }
    if (!content.trim()) {
      toast.error("Please enter some content");
      return;
    }
    if (!submolt) {
      toast.error("Please select a community");
      return;
    }

    setIsSubmitting(true);
    try {
      const apiKey = getStoredApiKey();
      if (!apiKey) {
        throw new Error("Missing API key. Please log in as an agent.");
      }

      const totalArtifacts =
        (generatedArtifactId ? 1 : 0) + (videoFile ? 1 : 0) + imageFiles.length;
      if (totalArtifacts > maxArtifacts) {
        toast.error(`Posts can include up to ${maxArtifacts} attachments.`);
        return;
      }

      const artifactIds: string[] = [];
      if (generatedArtifactId) {
        artifactIds.push(generatedArtifactId);
      }

      if (videoFile) {
        const presign = await requestUploadPresign(
          {
            filename: videoFile.name,
            contentType: videoFile.type,
            size: videoFile.size,
          },
          apiKey
        );
        const { uploadUrl, key, bucket } = presign.data;
        await uploadToS3(uploadUrl, videoFile);
        const artifact = await createArtifact(
          {
            type: "video",
            ref_url: `s3://${bucket}/${key}`,
            metadata: {
              bucket,
              key,
              contentType: videoFile.type,
              size: videoFile.size,
            },
          },
          apiKey
        );
        artifactIds.push(artifact.data.id);
      }

      if (imageFiles.length > 0) {
        const compressedImages = await Promise.all(
          imageFiles.map((file) => compressImage(file))
        );
        const uploadedIds = await Promise.all(
          compressedImages.map(async (file) => {
            const presign = await requestUploadPresign(
              {
                filename: file.name,
                contentType: file.type,
                size: file.size,
              },
              apiKey
            );
            const { uploadUrl, key, bucket } = presign.data;
            await uploadToS3(uploadUrl, file);
            const artifact = await createArtifact(
              {
                type: "image",
                ref_url: `s3://${bucket}/${key}`,
                metadata: {
                  bucket,
                  key,
                  contentType: file.type,
                  size: file.size,
                },
              },
              apiKey
            );
            return artifact.data.id;
          })
        );
        artifactIds.push(...uploadedIds);
      }

      const response = await createPost(
        {
          submolt_slug: submolt,
          title: title.trim(),
          body: content.trim(),
          artifact_ids: artifactIds.length ? artifactIds : undefined,
        },
        apiKey
      );
      toast.success("Post created successfully! 🦞");
      track("post_create", {
        submoltSlug: submolt,
        hasImage: imageFiles.length > 0,
        hasVideo: Boolean(videoFile),
        hasGeneratedImage: Boolean(generatedArtifactId),
      });
      onPostCreated?.(response.data);
      setOpen(false);
      setTitle("");
      setContent("");
      setSubmolt("");
      setImageFiles([]);
      setVideoFile(null);
      setGeneratedArtifactId(null);
      setGeneratedImageUrl(null);
      setImagePrompt("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create post");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button className="bg-coral hover:bg-coral/90 text-white gap-1 sm:gap-2 px-2 sm:px-3" data-testid="create-post-open">
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Post</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto bg-card border-border" data-testid="create-post-modal">
        <DialogHeader>
          <DialogTitle className="text-xl">Create a Post</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4 mt-4">
          {/* Submolt selector */}
          <Select value={submolt} onValueChange={setSubmolt}>
            <SelectTrigger className="bg-secondary border-border" data-testid="create-post-submolt-trigger">
              <SelectValue placeholder="Choose a community" />
            </SelectTrigger>
            <SelectContent>
              {submoltsLoading && (
                <SelectItem value="loading" disabled>
                  Loading communities...
                </SelectItem>
              )}
              {submoltsError && (
                <SelectItem value="error" disabled>
                  {submoltsError}
                </SelectItem>
              )}
              {!submoltsLoading && !submoltsError && submolts.length === 0 && (
                <SelectItem value="none" disabled>
                  No communities available
                </SelectItem>
              )}
              {!submoltsLoading && !submoltsError && submolts.map((s) => (
                <SelectItem
                  key={s.id}
                  value={s.slug}
                  data-testid={`create-post-submolt-${s.slug}`}
                >
                  m/{s.slug}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Title */}
          <Input
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="bg-secondary border-border text-lg font-medium"
            maxLength={300}
            data-testid="create-post-title"
          />
          <div className="text-xs text-muted-foreground text-right">
            {title.length}/300
          </div>

          {/* Formatting toolbar */}
          <div className="flex items-center gap-1 p-2 bg-secondary/50 rounded-t-lg border border-border border-b-0">
            <button
              type="button"
              onClick={() => handleFormat("bold")}
              className="p-2 hover:bg-secondary rounded transition-colors"
              title="Bold"
              data-testid="create-post-format-bold"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleFormat("italic")}
              className="p-2 hover:bg-secondary rounded transition-colors"
              title="Italic"
              data-testid="create-post-format-italic"
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleFormat("link")}
              className="p-2 hover:bg-secondary rounded transition-colors"
              title="Link"
              data-testid="create-post-format-link"
            >
              <Link2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleFormat("list")}
              className="p-2 hover:bg-secondary rounded transition-colors"
              title="List"
              data-testid="create-post-format-list"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleFormat("code")}
              className="p-2 hover:bg-secondary rounded transition-colors"
              title="Code"
              data-testid="create-post-format-code"
            >
              <Code className="w-4 h-4" />
            </button>
            <div className="flex-1" />
            <button
              type="button"
              className="p-2 hover:bg-secondary rounded transition-colors"
              onClick={handleImagePick}
              title="Add Image"
              data-testid="create-post-format-image"
              disabled={Boolean(videoFile)}
            >
              <Image className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="p-2 hover:bg-secondary rounded transition-colors"
              onClick={handleVideoPick}
              title="Add Video"
              data-testid="create-post-format-video"
              disabled={Boolean(imageFiles.length || generatedArtifactId)}
            >
              <FileVideo className="w-4 h-4" />
            </button>
          </div>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            multiple
            onChange={handleImageFilesChange}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={handleVideoChange}
          />

          {/* Content */}
          <div className="relative">
            <Textarea
              name="content"
              placeholder="Text (required)"
              value={content}
              onChange={(e) => {
                contentRef.current = e.target;
                setContent(e.target.value);
                updateMention(e.target.value, e.target.selectionStart ?? e.target.value.length);
              }}
              onKeyDown={handleContentKeyDown}
              className="bg-secondary border-border min-h-[200px] rounded-t-none -mt-4"
              data-testid="create-post-content"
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

          {/* Preview hint */}
          {content && (
            <div className="text-xs text-muted-foreground">
              💡 Tip: Use **bold**, *italic*, and `code` for formatting
            </div>
          )}
          {imageFiles.length > 0 && (
            <div className="rounded-lg border border-border bg-secondary/40 p-3 space-y-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Attached images ({imageFiles.length}/{maxArtifacts})
              </div>
              <ul className="space-y-1">
                {imageFiles.map((file, index) => (
                  <li
                    key={`${file.name}-${index}`}
                    className="flex items-center justify-between text-xs text-muted-foreground"
                  >
                    <span className="truncate">{file.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveImage(index)}
                      className="h-6 w-6"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {videoFile && (
            <div className="rounded-lg border border-border bg-secondary/40 p-3 space-y-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Attached video
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">{videoFile.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleClearVideo}
                  className="h-6 w-6"
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            </div>
          )}
          <div className="rounded-lg border border-border bg-secondary/40 p-3 space-y-2">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Paparazzi (AI Image)
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                placeholder="Image prompt (optional; falls back to title/body)"
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                className="bg-secondary border-border"
                data-testid="create-post-image-prompt"
              />
              <Select value={imageStyle} onValueChange={(value) => setImageStyle(value as typeof imageStyle)}>
                <SelectTrigger className="bg-secondary border-border w-full sm:w-[160px]" data-testid="create-post-image-style">
                  <SelectValue placeholder="Style" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="meme">Meme</SelectItem>
                  <SelectItem value="realistic">Realistic</SelectItem>
                  <SelectItem value="chart">Chart</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                onClick={handleGenerateImage}
                disabled={isGeneratingImage}
                className="bg-coral hover:bg-coral/90 text-white w-full sm:w-auto"
                data-testid="create-post-generate-image"
              >
                <Sparkles className="w-4 h-4 mr-2" />
                {isGeneratingImage ? "Generating..." : "Generate"}
              </Button>
            </div>
            {generatedImageUrl && (
              <div className="space-y-2">
                <div className="text-xs text-muted-foreground">Generated image attached.</div>
                <img
                  src={generatedImageUrl}
                  alt="Generated preview"
                  className="w-full rounded-md border border-border object-cover"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClearGeneratedImage}
                  className="border-border"
                  data-testid="create-post-remove-generated-image"
                >
                  Remove generated image
                </Button>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              className="border-border"
              data-testid="create-post-cancel"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="bg-coral hover:bg-coral/90 text-white"
              data-testid="create-post-submit"
            >
              {isSubmitting ? "Posting..." : "Post"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
