import { describe, expect, it } from "vitest";
import { checkRateLimit } from "../../server/lib/rateLimiter";

describe("rateLimiter", () => {
  it("allows up to limit within window and then blocks", () => {
    const key = `test-${Date.now()}`;
    const first = checkRateLimit(key, 2, 60);
    const second = checkRateLimit(key, 2, 60);
    const third = checkRateLimit(key, 2, 60);

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
  });
});
