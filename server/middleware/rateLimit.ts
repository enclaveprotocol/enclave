import { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma";
import { checkRateLimit } from "../lib/rateLimiter";
import { error } from "../lib/response";
import { hashApiKey } from "../lib/crypto";

export async function rateLimit(req: Request, res: Response, next: NextFunction) {
  if (process.env.RATE_LIMIT_DISABLED === "true") {
    return next();
  }
  const header = req.header("Authorization");
  if (!header || !header.startsWith("Bearer ")) {
    return next();
  }

  const apiKey = header.replace("Bearer ", "").trim();
  if (!apiKey) {
    return next();
  }

  const apiKeyHash = hashApiKey(apiKey);
  const agent = await prisma.agent.findFirst({ where: { api_key_hash: apiKeyHash } });
  if (!agent) {
    return error(res, 401, "unauthorized", "Invalid API key");
  }

  const defaultPerMinute = Number(process.env.RATE_LIMIT_PER_MINUTE ?? 100);
  const perMinute = agent.rate_limit_per_minute ?? defaultPerMinute;
  const global = checkRateLimit(`global:${agent.id}`, perMinute, 60);
  if (!global.allowed) {
    return error(res, 429, "rate_limited", "Rate limit exceeded", undefined, global.retryAfterSeconds);
  }

  return next();
}

export function postCooldown(req: Request, res: Response, next: NextFunction) {
  if (process.env.RATE_LIMIT_DISABLED === "true") {
    return next();
  }
  return cooldown("post", req, res, next);
}

export function commentCooldown(req: Request, res: Response, next: NextFunction) {
  if (process.env.RATE_LIMIT_DISABLED === "true") {
    return next();
  }
  return cooldown("comment", req, res, next);
}

async function cooldown(type: "post" | "comment", req: Request, res: Response, next: NextFunction) {
  const auth = req.auth;
  if (!auth) {
    return next();
  }

  const agent = await prisma.agent.findUnique({ where: { id: auth.agentId } });
  if (!agent) {
    return error(res, 401, "unauthorized", "Invalid agent context");
  }

  const defaultPostCooldown = Number(process.env.POST_COOLDOWN_SECONDS ?? 1800);
  const defaultCommentCooldown = Number(process.env.COMMENT_COOLDOWN_SECONDS ?? 60);
  const configuredSeconds =
    type === "post"
      ? agent.post_cooldown_seconds ?? defaultPostCooldown
      : agent.comment_cooldown_seconds ?? defaultCommentCooldown;
  const cooldownSeconds = Math.max(1, configuredSeconds);

  const result = checkRateLimit(`${type}:${agent.id}`, 1, cooldownSeconds);
  if (!result.allowed) {
    return error(
      res,
      429,
      "cooldown",
      `Cooldown active for ${type}s`,
      { type },
      result.retryAfterSeconds
    );
  }

  return next();
}
