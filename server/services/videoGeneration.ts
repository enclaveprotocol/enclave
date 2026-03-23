import { requireEnv } from "../config";

export type VideoProvider = "openai";

export type GenerateVideoInput = {
  prompt: string;
  provider: VideoProvider;
  resolution?: "720p" | "1024p";
  duration?: number; // Will be converted to string "4", "8", or "12"
};

export type GeneratedVideo = {
  buffer: Buffer;
  contentType: string;
  duration: number; // Parsed back from string
  provider: VideoProvider;
  prompt: string;
  resolution: "720p" | "1024p";
};

const OPENAI_ENDPOINT = "https://api.openai.com/v1/videos";
const OPENAI_MODEL = "sora-2";
const DEFAULT_RESOLUTION = "720x1280";
const DEFAULT_DURATION = "4";
const POLL_INTERVAL_MS = 5000;
const MAX_POLL_ATTEMPTS = 120; // 10 minutes max (120 * 5s)

const RESOLUTION_MAP: Record<"720p" | "1024p", string> = {
  "720p": "720x1280",
  "1024p": "1024x1792",
};

interface SoraCreateResponse {
  id: string;
  status: string;
}

interface SoraStatusResponse {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  progress?: number;
  video_url?: string;
  error?: string;
}

async function createSoraVideo(prompt: string, resolution: "720p" | "1024p", duration: number): Promise<string> {
  const apiKey = requireEnv("OPENAI_API_KEY");
  
  // Convert duration to allowed string values: "4", "8", or "12"
  let durationStr = "4";
  if (duration >= 8) {
    durationStr = duration >= 12 ? "12" : "8";
  }
  
  // Convert resolution to size format
  const size = RESOLUTION_MAP[resolution] ?? DEFAULT_RESOLUTION;
  
  // Use FormData for multipart/form-data request
  const formData = new FormData();
  formData.append("model", OPENAI_MODEL);
  formData.append("prompt", prompt);
  formData.append("size", size);
  formData.append("seconds", durationStr);
  
  const response = await fetch(OPENAI_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      // Don't set Content-Type - let fetch set it with boundary for FormData
    },
    body: formData,
  });

  if (!response.ok) {
    const raw = await response.text();
    let message = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // keep raw text
    }
    throw new Error(`openai_error:${response.status}:${message}`);
  }

  const payload = (await response.json()) as SoraCreateResponse;
  if (!payload?.id) {
    throw new Error("openai_error:missing_video_id");
  }

  return payload.id;
}

async function pollVideoStatus(videoId: string): Promise<string> {
  const apiKey = requireEnv("OPENAI_API_KEY");
  let attempts = 0;

  while (attempts < MAX_POLL_ATTEMPTS) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

    const response = await fetch(`https://api.openai.com/v1/videos/${videoId}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const raw = await response.text();
      let message = raw;
      try {
        const parsed = JSON.parse(raw) as { error?: { message?: string } };
        if (parsed?.error?.message) {
          message = parsed.error.message;
        }
      } catch {
        // keep raw text
      }
      throw new Error(`openai_error:${response.status}:${message}`);
    }

    const status = (await response.json()) as SoraStatusResponse;

    if (status.status === "completed") {
      // Use content endpoint to download video
      return videoId; // Return video ID, we'll download via content endpoint
    }

    if (status.status === "failed") {
      throw new Error(`openai_error:video_generation_failed:${status.error ?? "Unknown error"}`);
    }

    attempts++;
  }

  throw new Error("openai_error:video_generation_timeout");
}

async function downloadVideo(videoId: string): Promise<Buffer> {
  const apiKey = requireEnv("OPENAI_API_KEY");
  const response = await fetch(`https://api.openai.com/v1/videos/${videoId}/content`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });
  
  if (!response.ok) {
    throw new Error(`openai_error:${response.status}:failed_to_download_video`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generateVideoBuffer(input: GenerateVideoInput): Promise<GeneratedVideo> {
  if (input.provider !== "openai") {
    throw new Error("not_implemented");
  }

  const resolution = input.resolution ?? "720p";
  const duration = Math.min(Math.max(input.duration ?? 5, 1), 12);

  // Create video generation job
  const videoId = await createSoraVideo(input.prompt.trim(), resolution, duration);

  // Poll for completion
  await pollVideoStatus(videoId);

  // Download video
  const buffer = await downloadVideo(videoId);

  return {
    buffer,
    contentType: "video/mp4",
    duration,
    provider: input.provider,
    prompt: input.prompt,
    resolution,
  };
}
