import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO_ROOT = process.cwd();
const TICKETS_DIR = path.join(REPO_ROOT, "tickets");
const EVALUATIONS_DIR = path.join(
  REPO_ROOT,
  "docs",
  "context_engineering",
  "evaluations",
);

export type TicketFile = {
  number: number;
  filename: string;
  basename: string;
};

type CliOptions = {
  ticketsSpec: string | null;
  dryRun: boolean;
  timestampOverride: string | null;
  model: string | null;
  profile: string | null;
  configs: string[];
  noSummary: boolean;
};

export function parseTicketSpec(spec: string): number[] {
  const trimmed = spec.trim();
  if (!trimmed) {
    throw new Error("--tickets spec is empty");
  }

  const results = new Set<number>();
  const parts = trimmed.split(",").map((part) => part.trim());

  for (const part of parts) {
    if (!part) {
      continue;
    }
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);
      if (Number.isNaN(start) || Number.isNaN(end)) {
        throw new Error(`Invalid ticket range: ${part}`);
      }
      if (start > end) {
        throw new Error(`Invalid ticket range (start > end): ${part}`);
      }
      for (let i = start; i <= end; i += 1) {
        results.add(i);
      }
      continue;
    }

    const single = Number.parseInt(part, 10);
    if (Number.isNaN(single)) {
      throw new Error(`Invalid ticket value: ${part}`);
    }
    results.add(single);
  }

  return Array.from(results).sort((a, b) => a - b);
}

export function listTicketFiles(ticketDir: string): TicketFile[] {
  if (!fs.existsSync(ticketDir)) {
    throw new Error(`Tickets directory not found: ${ticketDir}`);
  }

  const entries = fs.readdirSync(ticketDir);
  const tickets: TicketFile[] = [];

  for (const entry of entries) {
    if (!entry.endsWith(".md")) {
      continue;
    }
    const match = entry.match(/^(\d+)-/);
    if (!match) {
      continue;
    }
    const number = Number.parseInt(match[1], 10);
    if (Number.isNaN(number)) {
      continue;
    }
    const basename = entry.replace(/\.md$/, "");
    tickets.push({ number, filename: entry, basename });
  }

  return tickets.sort((a, b) => a.number - b.number);
}

export function formatTimestamp(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day}_${hours}${minutes}${seconds}`;
}

export function buildEvaluationPath(
  timestamp: string,
  ticketBasename: string,
): string {
  return path.join(
    EVALUATIONS_DIR,
    `${timestamp}_evaluation_${ticketBasename}.md`,
  );
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    ticketsSpec: null,
    dryRun: false,
    timestampOverride: null,
    model: null,
    profile: null,
    configs: [],
    noSummary: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case "--tickets":
        options.ticketsSpec = argv[i + 1] ?? "";
        i += 1;
        break;
      case "--dry-run":
        options.dryRun = true;
        break;
      case "--timestamp":
        options.timestampOverride = argv[i + 1] ?? "";
        i += 1;
        break;
      case "--model":
        options.model = argv[i + 1] ?? "";
        i += 1;
        break;
      case "--profile":
        options.profile = argv[i + 1] ?? "";
        i += 1;
        break;
      case "--config":
        options.configs.push(argv[i + 1] ?? "");
        i += 1;
        break;
      case "--no-summary":
        options.noSummary = true;
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function printHelp(): void {
  const helpText = `Usage: pnpm evaluate:tickets [options]

Options:
  --tickets <spec>     Comma-separated list/range (e.g. 001,005-010)
  --dry-run            Print planned commands without running Codex
  --timestamp <value>  Override timestamp (YYYY-MM-DD_HHMMSS)
  --model <model>      Codex model
  --profile <profile>  Codex profile
  --config <key=value> Codex config override (repeatable)
  --no-summary         Skip summary generation
  -h, --help           Show this help
`;
  process.stdout.write(helpText);
}

function assertCodexAvailable(): void {
  const result = spawnSync("codex", ["--version"], { stdio: "ignore" });
  if (result.status !== 0) {
    throw new Error(
      "Codex CLI is not available. Install/login before running this script.",
    );
  }
}

function buildCodexArgs(
  options: CliOptions,
  prompt: string,
): { cmd: string; args: string[] } {
  const args: string[] = [];

  if (options.model) {
    args.push("-m", options.model);
  }
  if (options.profile) {
    args.push("-p", options.profile);
  }
  for (const config of options.configs) {
    if (config) {
      args.push("-c", config);
    }
  }

  args.push("-C", REPO_ROOT);
  args.push("-s", "workspace-write");
  args.push("-a", "never");
  args.push("exec", prompt);

  return { cmd: "codex", args };
}

function buildTicketPrompt(ticketFile: TicketFile, evalPath: string): string {
  return (
    "Use the cce-evaluate-implementation workflow and template. " +
    "Context root is `docs/context_engineering`. " +
    `Evaluate implementation for ticket file \`tickets/${ticketFile.filename}\`. ` +
    "Use file:line evidence for claims. " +
    "If you run tests, list commands; otherwise note none. " +
    `Write the evaluation to \`${evalPath}\`. ` +
    "Do not perform git operations."
  );
}

function buildSummaryPrompt(evaluationPaths: string[], outputPath: string): string {
  const pathList = evaluationPaths
    .map((item) => `- ${item}`)
    .join("\n");

  return (
    "Using the evaluation files created in this run:\n" +
    `${pathList}\n\n` +
    "Write a ticket status summary in the existing format, including executive summary, per-ticket " +
    "status for 001-075, and testing review. " +
    `Write the summary to \`${outputPath}\`. ` +
    "Use file:line evidence where applicable and keep formatting consistent with existing " +
    "*_evaluation_ticket-status.md files. " +
    "Do not perform git operations."
  );
}

function selectTickets(
  allTickets: TicketFile[],
  spec: string | null,
): TicketFile[] {
  if (!spec) {
    return allTickets;
  }

  const numbers = parseTicketSpec(spec);
  const numberSet = new Set(numbers);
  const selection = allTickets.filter((ticket) => numberSet.has(ticket.number));

  if (selection.length === 0) {
    throw new Error("No tickets matched the provided --tickets spec.");
  }

  return selection;
}

function runCodex(prompt: string, options: CliOptions): void {
  const { cmd, args } = buildCodexArgs(options, prompt);
  const result = spawnSync(cmd, args, { stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`Codex failed with exit code ${result.status}`);
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  assertCodexAvailable();

  const tickets = listTicketFiles(TICKETS_DIR);
  const selection = selectTickets(tickets, options.ticketsSpec);
  const timestamp = options.timestampOverride || formatTimestamp(new Date());

  fs.mkdirSync(EVALUATIONS_DIR, { recursive: true });

  const evaluationPaths: string[] = [];

  for (const ticket of selection) {
    const evalPath = buildEvaluationPath(timestamp, ticket.basename);
    evaluationPaths.push(evalPath);
    const prompt = buildTicketPrompt(ticket, evalPath);
    const label = ticket.basename.padEnd(45, " ");
    const header = `Evaluating ${label} -> ${evalPath}`;
    process.stdout.write(`${header}\n`);

    if (!options.dryRun) {
      runCodex(prompt, options);
    }
  }

  if (!options.noSummary) {
    const summaryPath = path.join(
      EVALUATIONS_DIR,
      `${timestamp}_evaluation_ticket-status.md`,
    );
    const summaryPrompt = buildSummaryPrompt(evaluationPaths, summaryPath);
    process.stdout.write(`Generating summary -> ${summaryPath}\n`);
    if (!options.dryRun) {
      runCodex(summaryPrompt, options);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exit(1);
  });
}
