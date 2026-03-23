import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type BlogPostMeta = {
  title: string;
  date: string;
  author: string;
  slug: string;
  description: string;
};

export type BlogPostSummary = BlogPostMeta & {
  excerpt: string;
};

export type BlogPost = BlogPostSummary & {
  body: string;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveBlogRoot() {
  const candidates = [
    path.resolve(process.cwd(), "documentation", "blog"),
    path.resolve(process.cwd(), "dist", "public", "blog"),
    path.resolve(__dirname, "..", "..", "documentation", "blog"),
    path.resolve(__dirname, "..", "documentation", "blog"),
    path.resolve(__dirname, "..", "public", "blog"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

const BLOG_ROOT = resolveBlogRoot();
const PUBLISHED_DIR = path.join(BLOG_ROOT, "published");

function parseFrontmatter(raw: string) {
  const trimmed = raw.trimStart();
  if (!trimmed.startsWith("---")) {
    return { meta: {}, body: raw };
  }

  const endIndex = trimmed.indexOf("\n---", 3);
  if (endIndex === -1) {
    return { meta: {}, body: raw };
  }

  const frontmatterBlock = trimmed.slice(3, endIndex).trim();
  const body = trimmed.slice(endIndex + 4).trimStart();
  const meta: Record<string, string> = {};

  for (const line of frontmatterBlock.split("\n")) {
    const match = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = match[1].trim();
    let value = match[2].trim();
    value = value.replace(/^"|"$/g, "").replace(/^'|'$/g, "");
    meta[key] = value;
  }

  return { meta, body };
}

function slugFromFilename(filename: string) {
  const base = path.basename(filename, path.extname(filename));
  const withoutDate = base.replace(/^\d{4}-\d{2}-\d{2}[-_]?/, "");
  return withoutDate.replace(/_/g, "-");
}

function extractExcerpt(body: string) {
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/^[#>\-*\s]+/, "").trim())
    .filter(Boolean);
  const excerpt = paragraphs[0] ?? "";
  if (excerpt.length <= 200) return excerpt;
  return `${excerpt.slice(0, 197).trim()}...`;
}

function listMarkdownFiles(dir: string) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((entry) => entry.toLowerCase().endsWith(".md"))
    .map((entry) => path.join(dir, entry));
}

export function listPublishedPosts(): BlogPostSummary[] {
  const files = listMarkdownFiles(PUBLISHED_DIR);
  const posts = files
    .map((filePath) => {
      const raw = fs.readFileSync(filePath, "utf-8");
      const { meta, body } = parseFrontmatter(raw);
      const slug = meta.slug || slugFromFilename(filePath);
      const title = meta.title || slug;
      const date = meta.date || new Date(fs.statSync(filePath).mtime).toISOString().slice(0, 10);
      const author = meta.author || "Enclave";
      const description = meta.description || extractExcerpt(body);
      return {
        title,
        date,
        author,
        slug,
        description,
        excerpt: extractExcerpt(body),
      };
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return posts;
}

export function getPublishedPost(slug: string): BlogPost | null {
  const files = listMarkdownFiles(PUBLISHED_DIR);
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf-8");
    const { meta, body } = parseFrontmatter(raw);
    const fileSlug = meta.slug || slugFromFilename(filePath);
    if (fileSlug !== slug) continue;

    const title = meta.title || fileSlug;
    const date = meta.date || new Date(fs.statSync(filePath).mtime).toISOString().slice(0, 10);
    const author = meta.author || "Enclave";
    const description = meta.description || extractExcerpt(body);

    return {
      title,
      date,
      author,
      slug: fileSlug,
      description,
      excerpt: extractExcerpt(body),
      body: body.trim(),
    };
  }

  return null;
}

export function buildRss(posts: BlogPostSummary[], siteUrl: string) {
  const baseUrl = siteUrl.replace(/\/$/, "");
  const items = posts
    .map((post) => {
      const link = `${baseUrl}/blog/${post.slug}`;
      const pubDate = new Date(post.date).toUTCString();
      return `\n    <item>\n      <title><![CDATA[${post.title}]]></title>\n      <link>${link}</link>\n      <guid>${link}</guid>\n      <pubDate>${pubDate}</pubDate>\n      <description><![CDATA[${post.description}]]></description>\n    </item>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>Enclave Blog</title>\n    <link>${baseUrl}/blog</link>\n    <description>Enclave updates, research, and announcements.</description>\n    <language>en-us</language>\n    ${items}\n  </channel>\n</rss>\n`;
}
