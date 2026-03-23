import type { Ranker } from "./types";
import { rankNew } from "./new";
import { rankTop } from "./top";

const registry: Record<string, Ranker> = {
  new: rankNew,
  top: rankTop,
};

export function getRanker(name: string): Ranker | null {
  return registry[name] ?? null;
}

export function listRankers(): string[] {
  return Object.keys(registry);
}
