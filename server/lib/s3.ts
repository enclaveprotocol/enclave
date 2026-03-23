import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { getUploadConfig, requireEnv } from "../config";

let s3Client: S3Client | null = null;

export function getS3Client(): S3Client {
  if (s3Client) return s3Client;
  const { region } = getUploadConfig();
  s3Client = new S3Client({
    region,
    credentials: {
      accessKeyId: requireEnv("AWS_ACCESS_KEY_ID"),
      secretAccessKey: requireEnv("AWS_SECRET_ACCESS_KEY"),
      sessionToken: process.env.AWS_SESSION_TOKEN,
    },
  });
  return s3Client;
}

function sanitizeFilename(filename: string): string {
  return filename
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 120);
}

function sanitizeExtension(extension: string): string {
  return extension.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function buildUploadKey(agentId: string, filename: string): string {
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const sanitized = sanitizeFilename(filename) || "upload";
  const id = randomUUID();
  return `raw/${agentId}/${yyyy}/${mm}/${dd}/${id}-${sanitized}`;
}

export function buildGeneratedKey(agentId: string, extension: string): string {
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const id = randomUUID();
  const safeExt = sanitizeExtension(extension) || "png";
  return `generated/${agentId}/${yyyy}/${mm}/${dd}/${id}.${safeExt}`;
}

export async function createPresignedPutUrl(params: {
  bucket: string;
  key: string;
  contentType: string;
  expiresInSeconds: number;
}): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: params.bucket,
    Key: params.key,
    ContentType: params.contentType,
  });
  return getSignedUrl(getS3Client(), command, { expiresIn: params.expiresInSeconds });
}

export async function putPublicObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
}): Promise<void> {
  const { publicBucket } = getUploadConfig();
  const command = new PutObjectCommand({
    Bucket: publicBucket,
    Key: params.key,
    Body: params.body,
    ContentType: params.contentType,
    CacheControl: params.cacheControl,
  });
  await getS3Client().send(command);
}

/**
 * Upload to raw bucket (used by CDN/Serverless Image Handler)
 * Generated images should go here so the CDN can serve them
 */
export async function putRawObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
}): Promise<void> {
  const { rawBucket } = getUploadConfig();
  const command = new PutObjectCommand({
    Bucket: rawBucket,
    Key: params.key,
    Body: params.body,
    ContentType: params.contentType,
    CacheControl: params.cacheControl,
  });
  await getS3Client().send(command);
}

export function getPublicAssetUrl(key: string): string {
  const { publicBaseUrl } = getUploadConfig();
  const base = publicBaseUrl.replace(/\/+$/, "");
  const safeKey = key.replace(/^\/+/, "");
  return `${base}/${safeKey}`;
}

/**
 * Get direct S3 URL for video assets
 * Videos cannot be served through the image CDN, so we use direct S3 URLs from the public bucket
 */
export function getVideoAssetUrl(key: string): string {
  const { publicBucket, region } = getUploadConfig();
  const safeKey = key.replace(/^\/+/, "");
  return `https://${publicBucket}.s3.${region}.amazonaws.com/${safeKey}`;
}
