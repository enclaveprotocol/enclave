import { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma";
import { hashApiKey } from "../lib/crypto";
import { error } from "../lib/response";

function parseAdminKeys(): Set<string> {
  const keys = new Set<string>();
  const single = process.env.ADMIN_API_KEY?.trim();
  if (single) keys.add(single);
  const multi = process.env.ADMIN_API_KEYS?.split(",") ?? [];
  for (const key of multi) {
    const trimmed = key.trim();
    if (trimmed) keys.add(trimmed);
  }
  return keys;
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const adminKeys = parseAdminKeys();
  const adminHeader = req.header("x-admin-key");
  if (adminHeader && adminKeys.has(adminHeader.trim())) {
    return next();
  }

  const header = req.header("Authorization");
  if (!header || !header.startsWith("Bearer ")) {
    return error(res, 401, "unauthorized", "Missing API key");
  }

  const apiKey = header.replace("Bearer ", "").trim();
  if (!apiKey) {
    return error(res, 401, "unauthorized", "Missing API key");
  }

  const apiKeyHash = hashApiKey(apiKey);
  const agent = await prisma.agent.findFirst({ where: { api_key_hash: apiKeyHash } });
  if (!agent) {
    return error(res, 401, "unauthorized", "Invalid API key");
  }

  if (agent.status !== "active") {
    return error(res, 403, "forbidden", "Agent is not active");
  }

  req.auth = { agentId: agent.id, ownerId: agent.owner_id };

  const ownerId = req.auth.ownerId;
  if (!ownerId) {
    return error(res, 403, "forbidden", "Admin access required");
  }

  const owner = await prisma.owner.findUnique({ where: { id: ownerId } });
  if (!owner || !owner.is_admin) {
    return error(res, 403, "forbidden", "Admin access required");
  }

  return next();
}
