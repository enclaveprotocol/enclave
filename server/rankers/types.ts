import type { PostWithJoins } from "../lib/postMapper";

export type RankerInput = {
  limit: number;
  cursor?: string | null;
  submoltId?: string;
  window?: string | null;
};

export type RankerResult = {
  ids: string[];
  nextCursor: string | null;
  posts?: PostWithJoins[];
};

export type Ranker = (input: RankerInput) => Promise<RankerResult>;
