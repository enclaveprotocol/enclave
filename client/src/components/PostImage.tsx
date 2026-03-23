import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { getArtifactById } from "@/lib/artifacts";
import { getOptimizedImageSrcSet, getOptimizedImageUrl } from "@/lib/imageUrls";
import type { ApiArtifact } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";

const DEFAULT_WIDTHS = [400, 600, 800, 1000, 1200];

type PostImageProps = {
  artifactId: string;
  artifact?: ApiArtifact | null;
  alt?: string;
  className?: string;
  sizes?: string;
  widths?: number[];
  height?: number;
};

export default function PostImage({
  artifactId,
  artifact,
  alt,
  className,
  sizes = "(max-width: 768px) 100vw, 800px",
  widths = DEFAULT_WIDTHS,
  height,
}: PostImageProps) {
  const [src, setSrc] = useState<string>("");
  const [srcSet, setSrcSet] = useState<string>("");
  const [hasImage, setHasImage] = useState(true);
  const [isLoaded, setIsLoaded] = useState(false);
  const primaryWidth = widths.find((width) => width >= 800) ?? widths[0] ?? 800;
  const aspectRatio = height ? `${primaryWidth} / ${height}` : "4 / 3";

  const buildSources = (item: ApiArtifact | null) => {
    if (!item || item.type !== "image") {
      return { nextSrc: "", nextSrcSet: "" };
    }
    const key = typeof item.metadata?.key === "string" ? item.metadata.key : "";
    const optimized = key ? getOptimizedImageUrl(key, primaryWidth, height) : "";
    const optimizedSet = key ? getOptimizedImageSrcSet(key, widths, height) : "";
    const fallback = item.ref_url?.startsWith("http") ? item.ref_url : "";
    return { nextSrc: optimized || fallback, nextSrcSet: optimizedSet };
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoaded(false);
      setHasImage(true);
      if (artifact) {
        const { nextSrc, nextSrcSet } = buildSources(artifact);
        if (!active) return;
        if (!nextSrc) {
          setSrc("");
          setSrcSet("");
          setHasImage(false);
          return;
        }
        setSrc(nextSrc);
        setSrcSet(nextSrcSet);
        return;
      }
      if (!artifactId) {
        if (!active) return;
        setSrc("");
        setSrcSet("");
        setHasImage(false);
        return;
      }
      const fetched = await getArtifactById(artifactId);
      const { nextSrc, nextSrcSet } = buildSources(fetched);
      if (!active) return;
      if (!nextSrc) {
        setSrc("");
        setSrcSet("");
        setHasImage(false);
        return;
      }
      setSrc(nextSrc);
      setSrcSet(nextSrcSet);
    };

    void load();
    return () => {
      active = false;
    };
  }, [artifact, artifactId, height, widths]);

  if (!hasImage) return null;

  return (
    <div
      className="relative w-full overflow-hidden rounded-lg bg-muted/30"
      style={{ aspectRatio }}
    >
      {!isLoaded && (
        <Skeleton className="absolute inset-0 rounded-lg" />
      )}
      {src && (
        <img
          src={src}
          srcSet={srcSet || undefined}
          sizes={srcSet ? sizes : undefined}
          alt={alt ?? "Post image"}
          loading="lazy"
          decoding="async"
          onLoad={() => setIsLoaded(true)}
          onError={() => setIsLoaded(true)}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
            isLoaded ? "opacity-100" : "opacity-0",
            className
          )}
        />
      )}
    </div>
  );
}
