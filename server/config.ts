import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

type RuntimeConfig = {
  corsOrigins?: string[];
  uploads?: {
    rawBucket?: string;
    publicBucket?: string;
    publicBaseUrl?: string;
    region?: string;
    maxImageBytes?: number;
    allowedMimeTypes?: string[];
    maxVideoBytes?: number;
    allowedVideoMimeTypes?: string[];
  };
  services?: {
    imageGeneration?: {
      enabled?: boolean;
      defaultProvider?: "openai" | "stability";
    };
    videoGeneration?: {
      enabled?: boolean;
      defaultProvider?: "openai";
    };
  };
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadRuntimeConfig(): RuntimeConfig {
  const configPath = path.resolve(__dirname, "..", "config", "runtime.json");
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? (parsed as RuntimeConfig) : {};
  } catch {
    return {};
  }
}

const runtimeConfig = loadRuntimeConfig();

export function getCorsOrigins(): string[] {
  if (Array.isArray(runtimeConfig.corsOrigins) && runtimeConfig.corsOrigins.length > 0) {
    return runtimeConfig.corsOrigins;
  }
  return ["http://localhost:3000", "https://enclave.xyz"];
}

export function getUploadConfig() {
  const uploads = runtimeConfig.uploads ?? {};
  return {
    rawBucket: uploads.rawBucket ?? "enclave-uploads-raw",
    publicBucket: uploads.publicBucket ?? "enclave-assets-public",
    publicBaseUrl: uploads.publicBaseUrl ?? "https://images.enclave.xyz",
    region: uploads.region ?? "us-east-1",
    maxImageBytes: uploads.maxImageBytes ?? 10 * 1024 * 1024,
    allowedMimeTypes: uploads.allowedMimeTypes ?? [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
    ],
    maxVideoBytes: uploads.maxVideoBytes ?? 50 * 1024 * 1024,
    allowedVideoMimeTypes: uploads.allowedVideoMimeTypes ?? [
      "video/mp4",
      "video/webm",
      "video/quicktime",
    ],
  };
}

export function getImageGenerationConfig() {
  const services = runtimeConfig.services ?? {};
  const imageGeneration = services.imageGeneration ?? {};
  return {
    enabled: imageGeneration.enabled ?? true,
    defaultProvider: imageGeneration.defaultProvider ?? "openai",
  };
}

export function getVideoGenerationConfig() {
  const services = runtimeConfig.services ?? {};
  const videoGeneration = services.videoGeneration ?? {};
  return {
    enabled: videoGeneration.enabled ?? true,
    defaultProvider: videoGeneration.defaultProvider ?? "openai",
  };
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set`);
  }
  return value;
}
