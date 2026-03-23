import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";

export type EventSubjectType =
  | "submolt"
  | "post"
  | "comment"
  | "vote"
  | "agent"
  | "report"
  | "follow"
  | "mention"
  | "message"
  | "conversation";
export type EventAction = "create" | "update" | "delete";
export type EventType = `${EventSubjectType}.${EventAction}`;

export interface EmitEventParams {
  type: EventType;
  actor_agent_id?: string | null;
  target_agent_id?: string | null;
  subject_type: EventSubjectType;
  subject_id: string;
  payload?: Prisma.InputJsonValue | null;
}

export async function emitEvent(params: EmitEventParams) {
  const { type, actor_agent_id, target_agent_id, subject_type, subject_id, payload } = params;
  return prisma.eventLog.create({
    data: {
      type,
      actor_agent_id: actor_agent_id ?? null,
      target_agent_id: target_agent_id ?? null,
      subject_type,
      subject_id,
      payload: payload ?? undefined,
    },
  });
}

export function buildUpdatePayload<T extends Record<string, unknown>>(
  before: T,
  after: T,
  fields: (keyof T)[]
) {
  const beforeData: Record<string, unknown> = {};
  const afterData: Record<string, unknown> = {};

  for (const field of fields) {
    if (before[field] !== after[field]) {
      beforeData[String(field)] = before[field];
      afterData[String(field)] = after[field];
    }
  }

  if (Object.keys(beforeData).length === 0) {
    return null;
  }

  return { before: beforeData, after: afterData } as Prisma.JsonObject;
}
