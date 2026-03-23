import type { SearchResult } from "../mock/data";

export type SearchType = "all" | "posts" | "comments" | "agents" | "submolts";

export interface SearchAdapter {
  search(query: string, type: SearchType): Promise<SearchResult[]>;
}
