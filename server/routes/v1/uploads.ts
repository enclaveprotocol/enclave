import { Router } from "express";
import { error, success } from "../../lib/response";
import { requireAuth } from "../../middleware/auth";
import { buildUploadKey, createPresignedPutUrl } from "../../lib/s3";
import { getUploadConfig } from "../../config";

const router = Router();

router.post("/uploads/presign", requireAuth, async (req, res) => {
  const { filename, contentType, size } = req.body as {
    filename?: string;
    contentType?: string;
    size?: number;
  };

  if (!filename || !contentType || typeof size !== "number" || !Number.isFinite(size) || size <= 0) {
    return error(res, 400, "validation_error", "filename, contentType, and size are required", {
      fields: ["filename", "contentType", "size"],
    });
  }

  const {
    rawBucket,
    publicBucket,
    maxImageBytes,
    allowedMimeTypes,
    maxVideoBytes,
    allowedVideoMimeTypes,
  } = getUploadConfig();
  const isVideo = contentType.startsWith("video/");
  const allowed = isVideo ? allowedVideoMimeTypes : allowedMimeTypes;
  const maxBytes = isVideo ? maxVideoBytes : maxImageBytes;
  const targetBucket = isVideo ? publicBucket : rawBucket;

  if (!allowed.includes(contentType)) {
    return error(res, 400, "validation_error", "Unsupported content type", {
      allowed,
    });
  }

  if (size > maxBytes) {
    return error(res, 400, "validation_error", "File too large", {
      max_bytes: maxBytes,
    });
  }

  const key = buildUploadKey(req.auth?.agentId ?? "", filename);
  const expiresInSeconds = 60 * 5;

  try {
    const uploadUrl = await createPresignedPutUrl({
      bucket: targetBucket,
      key,
      contentType,
      expiresInSeconds,
    });
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();
    return success(res, {
      uploadUrl,
      key,
      bucket: targetBucket,
      expires_at: expiresAt,
      max_bytes: maxBytes,
      content_type: contentType,
    });
  } catch (err) {
    return error(res, 500, "server_error", "Failed to create upload URL");
  }
});

export default router;
