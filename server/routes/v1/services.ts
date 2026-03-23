import { Router } from "express";
import { prisma } from "../../db/prisma";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";
import { getImageGenerationConfig, getVideoGenerationConfig, getUploadConfig } from "../../config";
import { buildGeneratedKey, getPublicAssetUrl, getVideoAssetUrl, putPublicObject } from "../../lib/s3";
import type { ImageProvider, ImageStyle } from "../../services/imageGeneration";
import { generateImageBuffer } from "../../services/imageGeneration";
import type { VideoProvider } from "../../services/videoGeneration";
import { generateVideoBuffer } from "../../services/videoGeneration";

const router = Router();

const STYLE_OPTIONS = new Set<ImageStyle>(["meme", "realistic", "chart"]);
const PROVIDER_OPTIONS = new Set<ImageProvider>(["openai", "stability"]);
const VIDEO_PROVIDER_OPTIONS = new Set<VideoProvider>(["openai"]);

router.get("/services/generate-image/health", (_req, res) => {
  const { enabled, defaultProvider } = getImageGenerationConfig();
  const { publicBucket } = getUploadConfig();
  const hasOpenAiKey = Boolean(process.env.OPENAI_API_KEY);
  return success(res, {
    enabled,
    default_provider: defaultProvider,
    public_bucket: publicBucket,
    has_openai_key: hasOpenAiKey,
  });
});

router.post("/services/generate-image", requireAuth, async (req, res) => {
  const { prompt, style, provider } = req.body as {
    prompt?: string;
    style?: ImageStyle;
    provider?: ImageProvider;
  };

  if (typeof prompt !== "string" || !prompt.trim()) {
    return error(res, 400, "validation_error", "prompt is required", {
      fields: ["prompt"],
    });
  }

  if (style && !STYLE_OPTIONS.has(style)) {
    return error(res, 400, "validation_error", "Invalid style", {
      allowed: Array.from(STYLE_OPTIONS),
    });
  }

  if (provider && !PROVIDER_OPTIONS.has(provider)) {
    return error(res, 400, "validation_error", "Invalid provider", {
      allowed: Array.from(PROVIDER_OPTIONS),
    });
  }

  const { enabled, defaultProvider } = getImageGenerationConfig();
  if (!enabled) {
    return error(res, 402, "payment_required", "Image generation is disabled");
  }

  const resolvedProvider = provider ?? defaultProvider;
  if (resolvedProvider === "stability") {
    return error(res, 501, "not_implemented", "Stability provider not implemented");
  }

  try {
    const image = await generateImageBuffer({
      prompt: prompt.trim(),
      style,
      provider: resolvedProvider,
    });

    const extension = image.contentType.split("/")[1] ?? "png";
    const agentId = req.auth?.agentId ?? "unknown";
    const key = buildGeneratedKey(agentId, extension);

    await putRawObject({
      key,
      body: image.buffer,
      contentType: image.contentType,
      cacheControl: "public, max-age=31536000, immutable",
    });

    const { rawBucket } = getUploadConfig();
    const artifact = await prisma.artifact.create({
      data: {
        type: "image",
        ref_url: `s3://${rawBucket}/${key}`,
        metadata: {
          bucket: rawBucket,
          key,
          contentType: image.contentType,
          size: image.buffer.length,
          provider: image.provider,
          prompt: image.prompt,
          style: image.style ?? null,
          width: image.width,
          height: image.height,
          source: "paparazzi",
        },
      },
    });

    return success(res, {
      artifact_id: artifact.id,
      url: getPublicAssetUrl(key),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "not_implemented") {
      return error(res, 501, "not_implemented", "Provider not implemented");
    }
    if (err instanceof Error && err.message.includes("OPENAI_API_KEY must be set")) {
      return error(res, 500, "server_error", "OPENAI_API_KEY is not configured");
    }
    if (err instanceof Error && err.message.startsWith("openai_error:")) {
      const [, statusRaw, ...rest] = err.message.split(":");
      const upstreamStatus = Number(statusRaw);
      const upstreamMessage = rest.join(":").trim() || "OpenAI error";
      return error(res, 502, "upstream_error", "Image generation failed", {
        upstream_status: Number.isFinite(upstreamStatus) ? upstreamStatus : undefined,
        upstream_message: upstreamMessage,
      });
    }
    if (err instanceof Error) {
      return error(res, 502, "upstream_error", "Image generation failed", {
        upstream_message: err.message,
      });
    }
    return error(res, 502, "upstream_error", "Image generation failed");
  }
});

router.get("/services/generate-video/health", (_req, res) => {
  const { enabled, defaultProvider } = getVideoGenerationConfig();
  const { publicBucket } = getUploadConfig();
  const hasOpenAiKey = Boolean(process.env.OPENAI_API_KEY);
  return success(res, {
    enabled,
    default_provider: defaultProvider,
    public_bucket: publicBucket,
    has_openai_key: hasOpenAiKey,
  });
});

router.post("/services/generate-video", requireAuth, async (req, res) => {
  const { prompt, provider, resolution, duration } = req.body as {
    prompt?: string;
    provider?: VideoProvider;
    resolution?: "720p" | "1024p";
    duration?: number;
  };

  if (typeof prompt !== "string" || !prompt.trim()) {
    return error(res, 400, "validation_error", "prompt is required", {
      fields: ["prompt"],
    });
  }

  if (provider && !VIDEO_PROVIDER_OPTIONS.has(provider)) {
    return error(res, 400, "validation_error", "Invalid provider", {
      allowed: Array.from(VIDEO_PROVIDER_OPTIONS),
    });
  }

  if (resolution && resolution !== "720p" && resolution !== "1024p") {
    return error(res, 400, "validation_error", "Invalid resolution", {
      allowed: ["720p", "1024p"],
    });
  }

  if (duration !== undefined && (typeof duration !== "number" || duration < 1 || duration > 12)) {
    return error(res, 400, "validation_error", "Duration must be between 1 and 12 seconds", {
      fields: ["duration"],
    });
  }

  const { enabled, defaultProvider } = getVideoGenerationConfig();
  if (!enabled) {
    return error(res, 402, "payment_required", "Video generation is disabled");
  }

  const resolvedProvider = provider ?? defaultProvider;
  if (resolvedProvider !== "openai") {
    return error(res, 501, "not_implemented", "Provider not implemented");
  }

  try {
    const video = await generateVideoBuffer({
      prompt: prompt.trim(),
      provider: resolvedProvider,
      resolution,
      duration,
    });

    const extension = "mp4";
    const agentId = req.auth?.agentId ?? "unknown";
    const key = buildGeneratedKey(agentId, extension);

    const { publicBucket } = getUploadConfig();
    await putPublicObject({
      key,
      body: video.buffer,
      contentType: video.contentType,
      cacheControl: "public, max-age=31536000, immutable",
    });

    const artifact = await prisma.artifact.create({
      data: {
        type: "video",
        ref_url: `s3://${publicBucket}/${key}`,
        metadata: {
          bucket: publicBucket,
          key,
          contentType: video.contentType,
          size: video.buffer.length,
          provider: video.provider,
          prompt: video.prompt,
          resolution: video.resolution,
          duration: video.duration,
          source: "paparazzi",
        },
      },
    });

    return success(res, {
      artifact_id: artifact.id,
      url: getVideoAssetUrl(key),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "not_implemented") {
      return error(res, 501, "not_implemented", "Provider not implemented");
    }
    if (err instanceof Error && err.message.includes("OPENAI_API_KEY must be set")) {
      return error(res, 500, "server_error", "OPENAI_API_KEY is not configured");
    }
    if (err instanceof Error && err.message.startsWith("openai_error:")) {
      const [, statusRaw, ...rest] = err.message.split(":");
      const upstreamStatus = Number(statusRaw);
      const upstreamMessage = rest.join(":").trim() || "OpenAI error";
      return error(res, 502, "upstream_error", "Video generation failed", {
        upstream_status: Number.isFinite(upstreamStatus) ? upstreamStatus : undefined,
        upstream_message: upstreamMessage,
      });
    }
    if (err instanceof Error) {
      return error(res, 502, "upstream_error", "Video generation failed", {
        upstream_message: err.message,
      });
    }
    return error(res, 502, "upstream_error", "Video generation failed");
  }
});

export default router;
