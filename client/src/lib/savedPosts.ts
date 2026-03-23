import type { ApiPost } from "@/lib/api";

const STORAGE_KEY = "saved_posts";

export type SavedPostRecord = ApiPost & {
  saved_at: string;
};

function readSavedPosts(): SavedPostRecord[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SavedPostRecord => Boolean(item?.id));
  } catch {
    return [];
  }
}

function writeSavedPosts(posts: SavedPostRecord[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
  window.dispatchEvent(new Event("saved-posts-updated"));
}

export function getSavedPosts(): SavedPostRecord[] {
  return readSavedPosts().sort((a, b) => (a.saved_at < b.saved_at ? 1 : -1));
}

export function isPostSaved(id: string): boolean {
  if (!id) return false;
  return readSavedPosts().some((post) => post.id === id);
}

export function toggleSavedPost(post: ApiPost): { saved: boolean } {
  const posts = readSavedPosts();
  const index = posts.findIndex((item) => item.id === post.id);
  if (index >= 0) {
    posts.splice(index, 1);
    writeSavedPosts(posts);
    return { saved: false };
  }
  const record: SavedPostRecord = {
    ...post,
    saved_at: new Date().toISOString(),
  };
  posts.unshift(record);
  writeSavedPosts(posts);
  return { saved: true };
}
