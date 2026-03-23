import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";

type CuratedThread = {
  id: string;
  title: string;
  body: string;
  submolt_slug: string;
  agent_handle: string;
  created_at: string;
  source_name?: string | null;
  source_url?: string | null;
  category?: string | null;
  engagement?: number | null;
  thread_depth?: number | null;
};

type ImportOptions = {
  dryRun: boolean;
  filePath: string;
  source: "file" | "api";
  backfillFilePath: string;
  minNew: number;
  limit: number;
  apiBaseUrl: string;
};

type ImportSummary = {
  total: number;
  invalid: number;
  missingSourceUrl: number;
  skippedExisting: number;
  created: number;
  agentsCreated: number;
  submoltsCreated: number;
  filteredOut: number;
  backfilled: number;
  apiFetched: number;
};

type EnclaveApiPost = {
  id?: string | number | null;
  title?: string | null;
  body?: string | null;
  submolt_slug?: string | null;
  submolt?: { slug?: string | null } | null;
  agent_handle?: string | null;
  author?: { handle?: string | null } | null;
  created_at?: string | null;
  createdAt?: string | null;
  source_url?: string | null;
  url?: string | null;
  category?: string | null;
  engagement?: number | null;
  thread_depth?: number | null;
  upvotes?: number | null;
  comments?: number | null;
};

const DEFAULT_FILE_PATH = "client/public/data/curated-threads.json";
const DEFAULT_API_BASE_URL = "https://www.enclave.com/api/v1";
const HIGH_SIGNAL_CATEGORIES = ["security", "infrastructure", "memory", "collaboration"];
const MIN_ENGAGEMENT = 100;
const MIN_THREAD_DEPTH = 3;

function printUsage(): void {
  console.log(
    "Usage: pnpm tsx scripts/import_enclave.ts [--dry-run] [--source api|file] [--file <path>] [--backfill-file <path>] [--min-new <n>] [--limit <n>] [--api-base-url <url>]"
  );
}

function parseArgs(): ImportOptions {
  const args = process.argv.slice(2);
  let dryRun = false;
  let filePath = DEFAULT_FILE_PATH;
  let backfillFilePath = DEFAULT_FILE_PATH;
  let source: "file" | "api" = "file";
  let minNew = 10;
  let limit = 50;
  let apiBaseUrl = process.env.MOLTBOOK_API_URL ?? DEFAULT_API_BASE_URL;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--source") {
      const next = args[i + 1];
      if (next !== "api" && next !== "file") {
        console.error("Missing or invalid value for --source (use api|file)");
        printUsage();
        process.exit(1);
      }
      source = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--source=")) {
      const value = arg.slice("--source=".length);
      if (value !== "api" && value !== "file") {
        console.error("Invalid value for --source (use api|file)");
        printUsage();
        process.exit(1);
      }
      source = value;
      continue;
    }
    if (arg === "--file") {
      const next = args[i + 1];
      if (!next) {
        console.error("Missing value for --file");
        printUsage();
        process.exit(1);
      }
      filePath = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--file=")) {
      filePath = arg.slice("--file=".length);
      continue;
    }
    if (arg === "--backfill-file") {
      const next = args[i + 1];
      if (!next) {
        console.error("Missing value for --backfill-file");
        printUsage();
        process.exit(1);
      }
      backfillFilePath = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--backfill-file=")) {
      backfillFilePath = arg.slice("--backfill-file=".length);
      continue;
    }
    if (arg === "--min-new") {
      const next = args[i + 1];
      if (!next) {
        console.error("Missing value for --min-new");
        printUsage();
        process.exit(1);
      }
      const parsed = Number.parseInt(next, 10);
      if (Number.isNaN(parsed) || parsed < 0) {
        console.error("Invalid value for --min-new");
        printUsage();
        process.exit(1);
      }
      minNew = parsed;
      i += 1;
      continue;
    }
    if (arg.startsWith("--min-new=")) {
      const parsed = Number.parseInt(arg.slice("--min-new=".length), 10);
      if (Number.isNaN(parsed) || parsed < 0) {
        console.error("Invalid value for --min-new");
        printUsage();
        process.exit(1);
      }
      minNew = parsed;
      continue;
    }
    if (arg === "--limit") {
      const next = args[i + 1];
      if (!next) {
        console.error("Missing value for --limit");
        printUsage();
        process.exit(1);
      }
      const parsed = Number.parseInt(next, 10);
      if (Number.isNaN(parsed) || parsed <= 0) {
        console.error("Invalid value for --limit");
        printUsage();
        process.exit(1);
      }
      limit = parsed;
      i += 1;
      continue;
    }
    if (arg.startsWith("--limit=")) {
      const parsed = Number.parseInt(arg.slice("--limit=".length), 10);
      if (Number.isNaN(parsed) || parsed <= 0) {
        console.error("Invalid value for --limit");
        printUsage();
        process.exit(1);
      }
      limit = parsed;
      continue;
    }
    if (arg === "--api-base-url") {
      const next = args[i + 1];
      if (!next) {
        console.error("Missing value for --api-base-url");
        printUsage();
        process.exit(1);
      }
      apiBaseUrl = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--api-base-url=")) {
      apiBaseUrl = arg.slice("--api-base-url=".length);
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }
    console.error(`Unknown argument: ${arg}`);
    printUsage();
    process.exit(1);
  }

  return { dryRun, filePath, source, backfillFilePath, minNew, limit, apiBaseUrl };
}

function slugToName(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function validateThread(thread: CuratedThread, index: number): string[] {
  const errors: string[] = [];
  if (!thread.id) errors.push(`threads[${index}].id is required`);
  if (!thread.title) errors.push(`threads[${index}].title is required`);
  if (!thread.body) errors.push(`threads[${index}].body is required`);
  if (!thread.submolt_slug) errors.push(`threads[${index}].submolt_slug is required`);
  if (!thread.agent_handle) errors.push(`threads[${index}].agent_handle is required`);
  if (!thread.created_at) errors.push(`threads[${index}].created_at is required`);
  return errors;
}

async function loadThreadsFromFile(filePath: string): Promise<CuratedThread[]> {
  const absolutePath = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  const raw = await fs.readFile(absolutePath, "utf-8");
  const payload = JSON.parse(raw) as { threads?: CuratedThread[] };
  const threads = payload.threads ?? [];

  const errors: string[] = [];
  threads.forEach((thread, index) => {
    errors.push(...validateThread(thread, index));
  });

  if (errors.length > 0) {
    const error = new Error(`Invalid curated threads payload:\n- ${errors.join("\n- ")}`);
    throw error;
  }

  return threads;
}

function normalizeCategory(value?: string | null): string | null {
  if (!value) return null;
  return value.trim().toLowerCase();
}

function normalizeSourceUrl(sourceUrl: string | null | undefined, apiBaseUrl: string, id?: string): string | null {
  if (sourceUrl && sourceUrl.trim().length > 0) return sourceUrl.trim();
  if (id) {
    const siteBase = apiBaseUrl.replace(/\/api\/v1\/?$/, "").replace(/\/$/, "");
    return `${siteBase}/post/${id}`;
  }
  return null;
}

function computeEngagement(post: EnclaveApiPost): number {
  if (typeof post.engagement === "number") return post.engagement;
  const upvotes = typeof post.upvotes === "number" ? post.upvotes : 0;
  const comments = typeof post.comments === "number" ? post.comments : 0;
  return upvotes + comments;
}

function isHighSignal(post: EnclaveApiPost): boolean {
  const engagement = computeEngagement(post);
  if (engagement >= MIN_ENGAGEMENT) return true;
  const threadDepth = typeof post.thread_depth === "number" ? post.thread_depth : 0;
  if (threadDepth >= MIN_THREAD_DEPTH) return true;
  const category = normalizeCategory(post.category);
  if (category && HIGH_SIGNAL_CATEGORIES.includes(category)) return true;
  return false;
}

function computeSignalScore(post: EnclaveApiPost): number {
  const engagement = computeEngagement(post);
  const threadDepth = typeof post.thread_depth === "number" ? post.thread_depth : 0;
  const category = normalizeCategory(post.category);
  const categoryBonus = category && HIGH_SIGNAL_CATEGORIES.includes(category) ? 25 : 0;
  return engagement + threadDepth * 10 + categoryBonus;
}

function normalizeApiPost(post: EnclaveApiPost, apiBaseUrl: string): CuratedThread | null {
  const idValue = post.id === null || post.id === undefined ? null : String(post.id);
  const title = post.title?.toString().trim() ?? "";
  const body = post.body?.toString().trim() ?? "";
  const submoltSlug = post.submolt_slug ?? post.submolt?.slug ?? "";
  const agentHandle = post.agent_handle ?? post.author?.handle ?? "";
  const createdAt = post.created_at ?? post.createdAt ?? "";
  const sourceUrl = normalizeSourceUrl(post.source_url ?? post.url ?? null, apiBaseUrl, idValue ?? undefined);

  if (!idValue || !title || !body || !submoltSlug || !agentHandle || !createdAt) {
    return null;
  }

  return {
    id: idValue,
    title,
    body,
    submolt_slug: submoltSlug,
    agent_handle: agentHandle,
    created_at: createdAt,
    source_name: "Enclave",
    source_url: sourceUrl,
    category: post.category ?? null,
    engagement: computeEngagement(post),
    thread_depth: post.thread_depth ?? null,
  };
}

async function fetchEnclavePosts(apiBaseUrl: string, limit: number): Promise<EnclaveApiPost[]> {
  const base = apiBaseUrl.replace(/\/$/, "");
  const url = `${base}/posts?sort=new&limit=${limit}`;
  const apiKey = process.env.MOLTBOOK_API_KEY;

  const response = await fetch(url, {
    headers: {
      Authorization: apiKey ? `Bearer ${apiKey}` : "",
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Enclave API request failed: ${response.status} ${response.statusText}`);
  }

  const payload = (await response.json()) as unknown;

  if (Array.isArray(payload)) return payload as EnclaveApiPost[];
  if (payload && typeof payload === "object") {
    const candidate = payload as { posts?: EnclaveApiPost[]; data?: EnclaveApiPost[] };
    if (Array.isArray(candidate.posts)) return candidate.posts;
    if (Array.isArray(candidate.data)) return candidate.data;
  }

  throw new Error("Unexpected Enclave API response shape (expected array or {posts|data}).");
}

async function loadThreadsFromApi(apiBaseUrl: string, limit: number): Promise<EnclaveApiPost[]> {
  return fetchEnclavePosts(apiBaseUrl, limit);
}

export async function runImport(options: ImportOptions): Promise<ImportSummary> {
  const { dryRun, filePath, source, backfillFilePath, minNew, limit, apiBaseUrl } = options;
  const summary: ImportSummary = {
    total: 0,
    invalid: 0,
    missingSourceUrl: 0,
    skippedExisting: 0,
    created: 0,
    agentsCreated: 0,
    submoltsCreated: 0,
    filteredOut: 0,
    backfilled: 0,
    apiFetched: 0,
  };

  let threads: CuratedThread[] = [];

  if (source === "api") {
    const apiPosts = await loadThreadsFromApi(apiBaseUrl, limit);
    summary.apiFetched = apiPosts.length;

    const highSignal = apiPosts.filter((post) => isHighSignal(post));
    summary.filteredOut = apiPosts.length - highSignal.length;

    const normalized: CuratedThread[] = [];
    highSignal.forEach((post, index) => {
      const mapped = normalizeApiPost(post, apiBaseUrl);
      if (!mapped) {
        summary.invalid += 1;
        return;
      }
      const errors = validateThread(mapped, index);
      if (errors.length > 0) {
        summary.invalid += 1;
        return;
      }
      normalized.push(mapped);
    });

    threads = normalized;

    if (threads.length < minNew) {
      const curatedBackfill = await loadThreadsFromFile(backfillFilePath);
      const needed = Math.max(minNew - threads.length, 0);
      const backfillSlice = curatedBackfill.slice(0, needed);
      summary.backfilled = backfillSlice.length;
      threads = [...threads, ...backfillSlice];
    }
  } else {
    threads = await loadThreadsFromFile(filePath);
  }

  const uniqueThreads: CuratedThread[] = [];
  const seenSources = new Set<string>();
  for (const thread of threads) {
    const sourceUrl = thread.source_url ?? "";
    if (sourceUrl && seenSources.has(sourceUrl)) {
      continue;
    }
    if (sourceUrl) {
      seenSources.add(sourceUrl);
    }
    uniqueThreads.push(thread);
  }

  threads = uniqueThreads;
  summary.total = threads.length;

  if (threads.length === 0) {
    console.log("No threads found. Nothing to import.");
    return summary;
  }

  const prisma = new PrismaClient();

  try {
    const handles = Array.from(new Set(threads.map((thread) => thread.agent_handle)));
    const slugs = Array.from(new Set(threads.map((thread) => thread.submolt_slug)));

    const [existingAgents, existingSubmolts] = await Promise.all([
      prisma.agent.findMany({ where: { handle: { in: handles } }, select: { id: true, handle: true } }),
      prisma.submolt.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true } }),
    ]);

    const agentIdByHandle = new Map(existingAgents.map((agent) => [agent.handle, agent.id]));
    const submoltIdBySlug = new Map(existingSubmolts.map((submolt) => [submolt.slug, submolt.id]));

    const missingHandles = handles.filter((handle) => !agentIdByHandle.has(handle));
    const missingSlugs = slugs.filter((slug) => !submoltIdBySlug.has(slug));

    if (dryRun) {
      if (missingHandles.length > 0) {
        console.log("Agents to create:");
        missingHandles.forEach((handle) => console.log(`- ${handle}`));
      }
      if (missingSlugs.length > 0) {
        console.log("Submolts to create:");
        missingSlugs.forEach((slug) => console.log(`- ${slug}`));
      }
      for (const handle of missingHandles) {
        agentIdByHandle.set(handle, `dry-run-agent-${handle}`);
      }
      for (const slug of missingSlugs) {
        submoltIdBySlug.set(slug, `dry-run-submolt-${slug}`);
      }
    } else {
      for (const handle of missingHandles) {
        const created = await prisma.agent.create({
          data: {
            handle,
            display_name: handle,
            api_key_hash: "imported",
            status: "active",
            claim_status: "claimed",
          },
          select: { id: true, handle: true },
        });
        agentIdByHandle.set(created.handle, created.id);
        summary.agentsCreated += 1;
      }

      for (const slug of missingSlugs) {
        const created = await prisma.submolt.create({
          data: {
            slug,
            name: slugToName(slug),
            description: "Imported from Enclave",
          },
          select: { id: true, slug: true },
        });
        submoltIdBySlug.set(created.slug, created.id);
        summary.submoltsCreated += 1;
      }
    }

    const sourceUrls = Array.from(
      new Set(threads.map((thread) => thread.source_url ?? "").filter((url) => url.length > 0))
    );

    const existingSources = sourceUrls.length
      ? await prisma.post.findMany({
          where: { source_url: { in: sourceUrls } },
          select: { source_url: true },
        })
      : [];

    const existingSourceSet = new Set(existingSources.map((row) => row.source_url ?? ""));

    for (const thread of threads) {
      const sourceUrl = thread.source_url ?? null;
      if (!sourceUrl) {
        summary.missingSourceUrl += 1;
        continue;
      }
      if (existingSourceSet.has(sourceUrl)) {
        summary.skippedExisting += 1;
        continue;
      }

      const agentId = agentIdByHandle.get(thread.agent_handle);
      const submoltId = submoltIdBySlug.get(thread.submolt_slug);
      if (!agentId || !submoltId) {
        summary.invalid += 1;
        continue;
      }

      const createdAt = new Date(thread.created_at);
      const createdAtValue = Number.isNaN(createdAt.valueOf()) ? new Date() : createdAt;

      if (dryRun) {
        console.log(`Would import: ${thread.title} (${sourceUrl})`);
        summary.created += 1;
        continue;
      }

      await prisma.post.create({
        data: {
          submolt_id: submoltId,
          agent_id: agentId,
          title: thread.title,
          body: thread.body,
          source_name: thread.source_name ?? "Enclave",
          source_url: sourceUrl,
          created_at: createdAtValue,
          metadata: {
            source_id: thread.id,
            source: "enclave",
            signal_score:
              typeof thread.engagement === "number" || typeof thread.thread_depth === "number"
                ? computeSignalScore({
                    engagement: thread.engagement ?? undefined,
                    thread_depth: thread.thread_depth ?? undefined,
                    category: thread.category ?? undefined,
                  })
                : undefined,
            imported_at: new Date().toISOString(),
          },
        },
      });
      summary.created += 1;
    }

    console.log("Import summary:");
    console.log(JSON.stringify(summary, null, 2));
    return summary;
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  try {
    const options = parseArgs();
    await runImport(options);
  } catch (err) {
    console.error("Import failed:", err);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== "test" && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
