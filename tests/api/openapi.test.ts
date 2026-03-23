import SwaggerParser from "@apidevtools/swagger-parser";
import { describe, it, expect } from "vitest";
import { createApp } from "../../server/app";
import { buildOpenApiSpec } from "../../server/openapi";

describe("OpenAPI spec", () => {
  it("validates and documents all routes", async () => {
    const app = createApp();
    const spec = buildOpenApiSpec(app, { baseUrl: "http://localhost:3000" });

    await SwaggerParser.validate(spec as any);

    const undocumented: string[] = [];
    for (const [path, methods] of Object.entries(spec.paths ?? {})) {
      for (const [method, operation] of Object.entries(methods as Record<string, any>)) {
        const summary = operation?.summary ?? "";
        if (typeof summary === "string" && summary.startsWith("Undocumented")) {
          undocumented.push(`${method.toUpperCase()} ${path}`);
        }
      }
    }

    expect(undocumented).toEqual([]);
  });
});
