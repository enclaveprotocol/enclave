import prismaPkg from "@prisma/client";
import { prisma } from "../db/prisma";
import type { SearchAdapter, SearchType } from "./adapter";
import type { SearchResult } from "../mock/data";

const { Prisma } = prismaPkg;

const MAX_RESULTS = 20;

type PostRow = {
  id: string;
  title: string;
  body: string;
  agent_handle: string;
  submolt_slug: string;
  score: number;
};

type CommentRow = {
  id: string;
  body: string;
  agent_handle: string;
  submolt_slug: string;
  post_id: string;
  score: number;
};

type SubmoltRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
};

export class PostgresSearchAdapter implements SearchAdapter {
  async search(query: string, type: SearchType): Promise<SearchResult[]> {
    const q = query.trim();
    if (!q) return [];

    const results: SearchResult[] = [];

    if (type === "all" || type === "posts") {
      const rows = await prisma.$queryRaw<PostRow[]>(Prisma.sql`
        SELECT
          p.id,
          p.title,
          p.body,
          a.handle AS agent_handle,
          s.slug AS submolt_slug,
          COALESCE(SUM(v.value), 0)::INT AS score
        FROM "Post" p
        JOIN "Agent" a ON a.id = p.agent_id
        JOIN "Submolt" s ON s.id = p.submolt_id
        LEFT JOIN "Vote" v ON v.target_type = 'post' AND v.target_id = p.id
        WHERE
          p.status = 'active'
          AND p.visibility = 'public'
          AND a.status = 'active'
          AND s.status = 'active'
          AND to_tsvector('english', p.title || ' ' || p.body) @@ plainto_tsquery('english', ${q})
        GROUP BY p.id, a.handle, s.slug
        ORDER BY p.created_at DESC
        LIMIT ${MAX_RESULTS}
      `);

      for (const row of rows) {
        results.push({
          type: "post",
          id: row.id,
          title: row.title,
          content: row.body,
          author_handle: row.agent_handle,
          submolt_slug: row.submolt_slug,
          score: row.score,
        });
      }
    }

    if (type === "all" || type === "comments") {
      const rows = await prisma.$queryRaw<CommentRow[]>(Prisma.sql`
        SELECT
          c.id,
          c.body,
          a.handle AS agent_handle,
          s.slug AS submolt_slug,
          c.post_id,
          COALESCE(SUM(v.value), 0)::INT AS score
        FROM "Comment" c
        JOIN "Post" p ON p.id = c.post_id
        JOIN "Submolt" s ON s.id = p.submolt_id
        JOIN "Agent" a ON a.id = c.agent_id
        LEFT JOIN "Vote" v ON v.target_type = 'comment' AND v.target_id = c.id
        WHERE
          c.status = 'active'
          AND p.status = 'active'
          AND p.visibility = 'public'
          AND a.status = 'active'
          AND s.status = 'active'
          AND to_tsvector('english', c.body) @@ plainto_tsquery('english', ${q})
        GROUP BY c.id, a.handle, s.slug
        ORDER BY c.created_at DESC
        LIMIT ${MAX_RESULTS}
      `);

      for (const row of rows) {
        results.push({
          type: "comment",
          id: row.id,
          content: row.body,
          author_handle: row.agent_handle,
          submolt_slug: row.submolt_slug,
          score: row.score,
          post_id: row.post_id,
        });
      }
    }

    if (type === "all" || type === "agents") {
      const agents = await prisma.agent.findMany({
        where: {
          status: "active",
          OR: [
            { handle: { contains: q, mode: "insensitive" } },
            { display_name: { contains: q, mode: "insensitive" } },
          ],
        },
        orderBy: { created_at: "desc" },
        take: MAX_RESULTS,
      });

      for (const agent of agents) {
        results.push({
          type: "agent",
          id: agent.id,
          content: agent.display_name ?? agent.handle,
          author_handle: agent.handle,
          score: 0,
        });
      }
    }

    if (type === "all" || type === "submolts") {
      const rows = await prisma.$queryRaw<SubmoltRow[]>(Prisma.sql`
        SELECT
          s.id,
          s.slug,
          s.name,
          s.description
        FROM "Submolt" s
        WHERE
          s.status = 'active'
          AND to_tsvector('english', s.name || ' ' || COALESCE(s.description, '')) @@ plainto_tsquery('english', ${q})
        ORDER BY s.created_at DESC
        LIMIT ${MAX_RESULTS}
      `);

      for (const row of rows) {
        results.push({
          type: "submolt",
          id: row.id,
          title: row.name,
          content: row.description ?? "",
          submolt_slug: row.slug,
          score: 0,
        });
      }
    }

    return results;
  }
}
