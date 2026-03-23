import { PrismaClient } from "@prisma/client";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "node:child_process";

const TEST_TABLES = [
  "CommentArtifact",
  "PostArtifact",
  "Artifact",
  "Message",
  "ConversationParticipant",
  "Conversation",
  "Follow",
  "Mute",
  "EventLog",
  "Notification",
  "Report",
  "SavedPost",
  "SubmoltMembership",
  "NewsletterSignup",
  "Vote",
  "Comment",
  "Post",
  "Submolt",
  "Agent",
  "Owner",
];

let activeSchema: string | null = null;
let prisma: PrismaClient | null = null;
let adminPrisma: PrismaClient | null = null;

export function initTestSchema(fileUrl: string) {
  const filePath = fileURLToPath(fileUrl);
  const base = path.basename(filePath, path.extname(filePath));
  const schema = `test_${base.replace(/[^a-zA-Z0-9]+/g, "_").toLowerCase()}`;
  activeSchema = schema;
  process.env.DATABASE_URL = buildDatabaseUrlWithSchema(schema);
  if (prisma) {
    void prisma.$disconnect();
    prisma = null;
  }
  if (adminPrisma) {
    void adminPrisma.$disconnect();
    adminPrisma = null;
  }
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = "test";
  }
  if (process.env.RATE_LIMIT_DISABLED === undefined) {
    process.env.RATE_LIMIT_DISABLED = "true";
  }
  return schema;
}

export function getPrisma() {
  if (!prisma) {
    prisma = new PrismaClient();
  }
  return prisma;
}

export async function ensureTestSchema() {
  if (!activeSchema) {
    throw new Error("initTestSchema must be called before ensureTestSchema");
  }
  const admin = getAdminPrisma();
  await admin.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${activeSchema}";`);
  execSync("pnpm db:migrate", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: buildDatabaseUrlWithSchema(activeSchema) },
  });
}

export async function resetDb() {
  if (!activeSchema) {
    throw new Error("initTestSchema must be called before resetDb");
  }
  const admin = getAdminPrisma();
  for (const table of TEST_TABLES) {
    await admin.$executeRawUnsafe(`TRUNCATE TABLE "${activeSchema}"."${table}" RESTART IDENTITY CASCADE;`);
  }
}

export async function disconnectPrisma() {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
  if (adminPrisma) {
    await adminPrisma.$disconnect();
    adminPrisma = null;
  }
}

function getAdminPrisma() {
  if (!adminPrisma) {
    adminPrisma = new PrismaClient({
      datasources: {
        db: {
          url: buildDatabaseUrlWithSchema("public"),
        },
      },
    });
  }
  return adminPrisma;
}

function buildDatabaseUrlWithSchema(schema: string) {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error("DATABASE_URL must be set for tests");
  }
  const url = new URL(rawUrl);
  url.searchParams.set("schema", schema);
  return url.toString();
}
