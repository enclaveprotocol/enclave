import { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma";
import { hashApiKey } from "../lib/crypto";
import { error } from "../lib/response";

declare module "express-serve-static-core" {
  interface Request {
    auth?: { agentId: string; ownerId: string | null };
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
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
  return next();
}
