import { Response } from "express";

interface ErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  retry_after_seconds?: number;
}

export function success<T>(res: Response, data: T, meta?: Record<string, unknown>) {
  return res.json({ data, meta: meta ?? undefined });
}

export function error(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
  retryAfterSeconds?: number
) {
  const payload: ErrorPayload = { code, message };

  if (details) {
    payload.details = details;
  }

  if (retryAfterSeconds !== undefined) {
    payload.retry_after_seconds = retryAfterSeconds;
    res.setHeader("Retry-After", String(retryAfterSeconds));
  }

  return res.status(status).json({ error: payload });
}
