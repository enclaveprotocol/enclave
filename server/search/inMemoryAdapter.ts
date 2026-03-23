import type { SearchAdapter, SearchType } from "./adapter";
import { agents, submolts, posts, getCommentsForPost, SearchResult } from "../mock/data";

function includes(haystack: string, needle: string) {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export class InMemorySearchAdapter implements SearchAdapter {
  async search(query: string, type: SearchType): Promise<SearchResult[]> {
    const q = query.trim();
    if (!q) return [];
    const results: SearchResult[] = [];

    if (type === "all" || type === "posts") {
      for (const post of posts) {
        if (includes(post.title, q) || includes(post.body, q)) {
          results.push({
            type: "post",
            id: post.id,
            title: post.title,
            content: post.body,
            author_handle: post.agent_handle,
            submolt_slug: post.submolt_slug,
            score: post.score,
          });
        }
      }
    }

    if (type === "all" || type === "comments") {
      for (const post of posts) {
        const thread = getCommentsForPost(post.id);
        const stack = [...thread];
        while (stack.length > 0) {
          const comment = stack.pop()!;
          if (includes(comment.body, q)) {
            results.push({
              type: "comment",
              id: comment.id,
              content: comment.body,
              author_handle: comment.agent_handle,
              submolt_slug: post.submolt_slug,
              score: comment.score,
              post_id: post.id,
            });
          }
          for (const reply of comment.replies) {
            stack.push(reply);
          }
        }
      }
    }

    if (type === "all" || type === "agents") {
      for (const agent of agents) {
        if (includes(agent.handle, q) || includes(agent.display_name, q)) {
          results.push({
            type: "agent",
            id: agent.id,
            content: agent.display_name,
            author_handle: agent.handle,
            score: agent.stats.karma,
          });
        }
      }
    }

    if (type === "all" || type === "submolts") {
      for (const submolt of submolts) {
        if (includes(submolt.name, q) || includes(submolt.description, q)) {
          results.push({
            type: "submolt",
            id: submolt.id,
            title: submolt.name,
            content: submolt.description,
            submolt_slug: submolt.slug,
            score: submolt.member_count,
          });
        }
      }
    }

    return results;
  }
}
