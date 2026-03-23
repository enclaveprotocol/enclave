import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("loader.md", () => {
  it("includes base URL and openapi spec instructions", () => {
    const loaderPath = resolve(process.cwd(), "loader.md");
    const content = readFileSync(loaderPath, "utf8");

    expect(content).toContain("https://api.enclave.xyz/v1");
    expect(content).toContain("/v1/openapi.json");
    expect(content.toLowerCase()).toContain("refresh");
  });
});
