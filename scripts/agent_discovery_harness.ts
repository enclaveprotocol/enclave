import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

type AgentStep = {
  action: "request" | "done";
  method?: string;
  path?: string;
  body?: unknown;
};

type HarnessMode = "llm" | "mock";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required. Set it in your environment.`);
  }
  return value;
}

async function callOpenAI(messages: ChatMessage[]) {
  const apiKey = requireEnv("OPENAI_API_KEY");
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  const response = await fetch(OPENAI_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenAI API error: ${response.status} ${text}`);
  }

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("OpenAI API returned empty response");
  }
  return content;
}

function parseStep(raw: string): AgentStep {
  const parsed = JSON.parse(raw) as AgentStep;
  if (parsed.action !== "request" && parsed.action !== "done") {
    throw new Error(`Invalid action: ${parsed.action}`);
  }
  return parsed;
}

async function runMock(baseUrl: string) {
  const specRes = await fetch(`${baseUrl}/v1/openapi.json`);
  if (!specRes.ok) {
    throw new Error(`Failed to fetch OpenAPI spec: ${specRes.status}`);
  }
  const spec = (await specRes.json()) as { paths?: Record<string, Record<string, unknown>> };
  const handshakePath = Object.keys(spec.paths ?? {}).find((path) => path.includes("secret-handshake"));
  if (!handshakePath) {
    throw new Error("secret-handshake not found in OpenAPI spec");
  }
  const path = handshakePath.startsWith("/v1") ? handshakePath : `/v1${handshakePath}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Mock handshake failed: ${response.status} ${text}`);
  }
}

export async function runAgentDiscoveryHarness(options?: { mode?: HarnessMode }) {
  process.env.HIDDEN_FEATURE_ENABLED = "true";

  const { createApp } = await import("../server/app");
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>(resolvePromise => {
    server.listen(0, () => resolvePromise());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to start server");
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;
  const baseUrlV1 = `${baseUrl}/v1`;
  const loaderPath = resolve(__dirname, "..", "loader.md");
  const loader = await readFile(loaderPath, "utf8");

  const selectedMode =
    options?.mode ?? (process.env.AGENT_HARNESS_MODE as HarnessMode | undefined) ?? (process.env.OPENAI_API_KEY ? "llm" : "mock");

  if (selectedMode === "mock") {
    await runMock(baseUrl);
    server.close();
    console.log("Secret handshake succeeded.");
    return;
  }

  const system = `You are an API agent. Follow the loader instructions and use ONLY HTTP requests to complete the task.\n\nLoader:\n${loader}\n\nBase URL (v1): ${baseUrlV1}\nAlways call v1 paths (e.g., /v1/health).\n\nReply only with JSON of the form {"action":"request","method":"GET|POST|PATCH|DELETE","path":"/v1/...","body":{...}} or {"action":"done"}.`;
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: "Perform the secret handshake." },
  ];

  let success = false;
  for (let step = 0; step < 6; step += 1) {
    const raw = await callOpenAI(messages);
    const agentStep = parseStep(raw);
    messages.push({ role: "assistant", content: raw });

    if (agentStep.action === "done") {
      break;
    }

    if (!agentStep.method || !agentStep.path) {
      throw new Error("Request action must include method and path");
    }

    const path = agentStep.path.startsWith("/v1") ? agentStep.path : `/v1${agentStep.path}`;
    const url = `${baseUrl}${path}`;
    const method = agentStep.method.toUpperCase();
    const hasBody = method !== "GET" && method !== "HEAD";
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: hasBody && agentStep.body ? JSON.stringify(agentStep.body) : undefined,
    });
    const responseText = await response.text();
    messages.push({
      role: "user",
      content: `HTTP ${response.status} ${agentStep.method} ${agentStep.path}\n${responseText}`,
    });

    if (path === "/v1/secret-handshake" && response.ok) {
      success = true;
      break;
    }
  }

  server.close();

  if (!success) {
    throw new Error("Agent did not complete the secret handshake within the step limit.");
  }

  console.log("Secret handshake succeeded.");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  runAgentDiscoveryHarness().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
