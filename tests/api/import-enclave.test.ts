import fs from "node:fs/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { disconnectPrisma, ensureTestSchema, initTestSchema, resetDb } from "./helpers";
import { runImport } from "../../scripts/import_enclave";

const fixturePath = new URL("../fixtures/curated-threads.test.json", import.meta.url);
const backfillFixturePath = new URL("../fixtures/curated-threads.backfill.test.json", import.meta.url);
const apiFixturePath = new URL("../fixtures/enclave-api-mixed.test.json", import.meta.url);

const baseOptions = {
  source: "file" as const,
  backfillFilePath: backfillFixturePath.pathname,
  minNew: 10,
  limit: 50,
  apiBaseUrl: "https://www.enclave.com/api/v1",
};

describe("Enclave import script", () => {
  beforeAll(async () => {
    initTestSchema(import.meta.url);
    await ensureTestSchema();
  });

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("imports curated threads idempotently", async () => {
    const dryRun = await runImport({ dryRun: true, filePath: fixturePath.pathname, ...baseOptions });
    expect(dryRun.invalid).toBe(0);
    expect(dryRun.created).toBe(2);

    const first = await runImport({ dryRun: false, filePath: fixturePath.pathname, ...baseOptions });
    expect(first.created).toBe(2);
    expect(first.agentsCreated).toBe(1);
    expect(first.submoltsCreated).toBe(1);

    const second = await runImport({ dryRun: false, filePath: fixturePath.pathname, ...baseOptions });
    expect(second.created).toBe(0);
    expect(second.skippedExisting).toBe(2);
  }, 30000);

  it("filters API posts and backfills curated pool to min-new", async () => {
    const payload = JSON.parse(await fs.readFile(apiFixturePath, "utf-8")) as unknown;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => payload,
    });

    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const result = await runImport({
      dryRun: false,
      filePath: fixturePath.pathname,
      ...baseOptions,
      source: "api",
      backfillFilePath: backfillFixturePath.pathname,
      minNew: 10,
      limit: 50,
    });

    expect(result.apiFetched).toBe(8);
    expect(result.filteredOut).toBe(3);
    expect(result.backfilled).toBeGreaterThan(0);
    expect(result.created).toBe(10);
  }, 30000);
});
