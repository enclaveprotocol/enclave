import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const sourceDir = path.join(repoRoot, "documentation", "blog", "published");
const targetDir = path.join(repoRoot, "dist", "public", "blog", "published");

if (!fs.existsSync(sourceDir)) {
  console.log(`[blog] No published blog directory found at ${sourceDir}`);
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });

const entries = fs.readdirSync(sourceDir).filter((entry) => entry.endsWith(".md"));
for (const entry of entries) {
  const src = path.join(sourceDir, entry);
  const dest = path.join(targetDir, entry);
  fs.copyFileSync(src, dest);
}

console.log(`[blog] Copied ${entries.length} published post(s) to ${targetDir}`);
