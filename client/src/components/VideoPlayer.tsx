import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Captions,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ApiArtifact } from "@/lib/api";
import { getImageBaseUrl } from "@/lib/imageUrls";

type VideoSource = {
  src: string;
  label?: string;
  type?: string;
};

type VideoCaption = {
  src: string;
  label?: string;
  lang?: string;
  default?: boolean;
};

type VideoPlayerProps = {
  artifact: ApiArtifact;
  className?: string;
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getAssetUrl(artifact: ApiArtifact) {
  if (artifact.ref_url?.startsWith("http")) return artifact.ref_url;
  const keyFromMeta = typeof artifact.metadata?.key === "string" ? artifact.metadata.key : "";
  const bucketFromMeta = typeof artifact.metadata?.bucket === "string" ? artifact.metadata.bucket : "";
  const isS3Ref = artifact.ref_url?.startsWith("s3://");
  const keyFromRef = isS3Ref
    ? artifact.ref_url.replace(/^s3:\/\/[^/]+\//, "")
    : "";
  const bucketFromRef = isS3Ref
    ? artifact.ref_url.replace(/^s3:\/\/([^/]+)\/.*$/, "$1")
    : "";
  const key = keyFromMeta || keyFromRef;
  if (!key) return "";
  const assetBase = import.meta.env.VITE_PUBLIC_ASSET_BASE_URL ?? import.meta.env.VITE_ASSET_BASE_URL;
  if (assetBase) {
    const base = assetBase.replace(/\/+$/, "");
    return `${base}/${key.replace(/^\/+/, "")}`;
  }
  const bucket = bucketFromMeta || bucketFromRef;
  if (bucket) {
    const region = import.meta.env.VITE_ASSET_REGION ?? "us-east-1";
    const base = `https://${bucket}.s3.${region}.amazonaws.com`;
    return `${base}/${key.replace(/^\/+/, "")}`;
  }
  const fallbackBase = getImageBaseUrl().replace(/\/+$/, "");
  return `${fallbackBase}/${key.replace(/^\/+/, "")}`;
}

export default function VideoPlayer({ artifact, className }: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [activeSource, setActiveSource] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const preferenceKey = "enclave.videoQuality";

  const sources: VideoSource[] = useMemo(() => {
    const metaSources = Array.isArray(artifact.metadata?.sources)
      ? (artifact.metadata?.sources as VideoSource[])
      : [];
    const base = getAssetUrl(artifact);
    if (metaSources.length > 0) return metaSources;
    return base ? [{ src: base, label: "Auto", type: artifact.metadata?.contentType as string }] : [];
  }, [artifact]);

  const captions: VideoCaption[] = useMemo(() => {
    return Array.isArray(artifact.metadata?.captions)
      ? (artifact.metadata?.captions as VideoCaption[])
      : [];
  }, [artifact]);

  useEffect(() => {
    const handleFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => document.removeEventListener("fullscreenchange", handleFullscreen);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const handleTime = () => setCurrentTime(video.currentTime);
    const handleDuration = () => setDuration(video.duration);
    const handleLoaded = () => setErrorMessage(null);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleWaiting = () => setIsBuffering(true);
    const handlePlaying = () => setIsBuffering(false);
    const handleError = () => {
      setIsBuffering(false);
      setErrorMessage("Video failed to load.");
    };
    const handleVolume = () => {
      setVolume(video.volume);
      setMuted(video.muted);
    };
    video.addEventListener("timeupdate", handleTime);
    video.addEventListener("loadedmetadata", handleDuration);
    video.addEventListener("loadeddata", handleLoaded);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("error", handleError);
    video.addEventListener("volumechange", handleVolume);
    return () => {
      video.removeEventListener("timeupdate", handleTime);
      video.removeEventListener("loadedmetadata", handleDuration);
      video.removeEventListener("loadeddata", handleLoaded);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("waiting", handleWaiting);
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("error", handleError);
      video.removeEventListener("volumechange", handleVolume);
    };
  }, []);

  useEffect(() => {
    if (sources.length < 2) return;
    const stored = window.localStorage.getItem(preferenceKey);
    if (!stored) return;
    const idx = sources.findIndex((source) => (source.label ?? source.src) === stored);
    if (idx > -1) setActiveSource(idx);
  }, [sources]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  };

  const handleSeek = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = value;
    setCurrentTime(value);
  };

  const handleVolume = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    video.muted = value === 0;
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void container.requestFullscreen();
    }
  };

  const toggleCaptions = () => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = Array.from(video.textTracks ?? []);
    if (tracks.length === 0) return;
    const next = !captionsEnabled;
    tracks.forEach((track) => {
      track.mode = next ? "showing" : "disabled";
    });
    setCaptionsEnabled(next);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === " ") {
      event.preventDefault();
      togglePlay();
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      handleSeek(Math.max(0, currentTime - 5));
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      handleSeek(Math.min(duration, currentTime + 5));
    }
    if (event.key.toLowerCase() === "m") {
      event.preventDefault();
      toggleMute();
    }
    if (event.key.toLowerCase() === "f") {
      event.preventDefault();
      toggleFullscreen();
    }
  };

  const handleSourceChange = (index: number) => {
    const video = videoRef.current;
    if (!video) return;
    const next = sources[index];
    if (!next) return;
    const resumeTime = video.currentTime;
    video.src = next.src;
    video.load();
    video.currentTime = resumeTime;
    if (isPlaying) {
      void video.play();
    }
    setActiveSource(index);
    window.localStorage.setItem(preferenceKey, next.label ?? next.src);
  };

  if (sources.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-lg bg-black ${className ?? ""}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <video ref={videoRef} src={sources[activeSource].src} className="w-full" preload="metadata">
        {captions.map((caption) => (
          <track
            key={caption.src}
            src={caption.src}
            label={caption.label}
            srcLang={caption.lang}
            default={caption.default}
          />
        ))}
      </video>
      {isBuffering && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white text-sm">
          Loading…
        </div>
      )}
      {errorMessage && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white text-sm">
          {errorMessage}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-white">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="text-white hover:bg-white/10"
            onClick={togglePlay}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <input
            type="range"
            min={0}
            max={duration || 0}
            value={currentTime}
            step={0.1}
            onChange={(event) => handleSeek(Number(event.target.value))}
            className="h-1 w-full accent-coral"
          />
          <span className="text-xs tabular-nums">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-3 text-xs">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="text-white hover:bg-white/10"
            onClick={toggleMute}
          >
            {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(event) => handleVolume(Number(event.target.value))}
            className="h-1 w-24 accent-coral"
          />
          {captions.length > 0 && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className={`text-white hover:bg-white/10 ${captionsEnabled ? "bg-white/20" : ""}`}
              onClick={toggleCaptions}
            >
              <Captions className="h-4 w-4" />
            </Button>
          )}
          {sources.length > 1 && (
            <select
              value={activeSource}
              onChange={(event) => handleSourceChange(Number(event.target.value))}
              className="rounded bg-black/40 px-2 py-1 text-xs"
            >
              {sources.map((source, idx) => (
                <option key={source.src} value={idx}>
                  {source.label ?? `Source ${idx + 1}`}
                </option>
              ))}
            </select>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-white hover:bg-white/10"
              onClick={toggleFullscreen}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
