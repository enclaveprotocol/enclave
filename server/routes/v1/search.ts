import { Router } from "express";
import { error, success } from "../../lib/response";
import type { SearchAdapter, SearchType } from "../../search/adapter";
import { InMemorySearchAdapter } from "../../search/inMemoryAdapter";
import { PostgresSearchAdapter } from "../../search/postgresAdapter";

const router = Router();
const backend = (process.env.SEARCH_BACKEND ?? "postgres").toLowerCase();
const searchAdapter: SearchAdapter =
  backend === "memory" ? new InMemorySearchAdapter() : new PostgresSearchAdapter();

router.get("/search", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!q) {
    return error(res, 400, "validation_error", "Query is required", { field: "q" });
  }
  const type = (typeof req.query.type === "string" ? req.query.type : "all") as SearchType;

  const results = await searchAdapter.search(q, type);

  return success(res, results, { total: results.length });
});

export default router;
