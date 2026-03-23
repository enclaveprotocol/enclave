import { execSync } from "node:child_process";

export default async function globalSetup() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error("DATABASE_URL is required for Playwright E2E tests");
  }

  const env = { ...process.env, DATABASE_URL: dbUrl };
  execSync("pnpm db:rollback", { stdio: "inherit", env });
  execSync("pnpm db:migrate", { stdio: "inherit", env });
  execSync("pnpm db:seed", { stdio: "inherit", env });
}
