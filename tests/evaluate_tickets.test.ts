import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildEvaluationPath,
  formatTimestamp,
  listTicketFiles,
  parseTicketSpec,
} from "../scripts/evaluate_tickets";

describe("evaluate_tickets helpers", () => {
  it("parses ticket specs with ranges", () => {
    const result = parseTicketSpec("001,003-005,010");
    expect(result).toEqual([1, 3, 4, 5, 10]);
  });

  it("formats timestamps in local time", () => {
    const date = new Date("2026-01-31T03:04:05");
    expect(formatTimestamp(date)).toBe("2026-01-31_030405");
  });

  it("builds evaluation paths", () => {
    const path = buildEvaluationPath(
      "2026-01-31_030405",
      "012-epic-3-auth-identity-and-ownership",
    );
    expect(path).toContain(
      "docs/context_engineering/evaluations/2026-01-31_030405_evaluation_012-epic-3-auth-identity-and-ownership.md",
    );
  });

  it("lists ticket files sorted by prefix", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "tickets-"));
    fs.writeFileSync(path.join(tempDir, "010-foo.md"), "");
    fs.writeFileSync(path.join(tempDir, "002-bar.md"), "");
    fs.writeFileSync(path.join(tempDir, "README.md"), "");

    const tickets = listTicketFiles(tempDir);
    expect(tickets.map((ticket) => ticket.number)).toEqual([2, 10]);
  });
});
