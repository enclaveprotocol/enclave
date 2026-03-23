import { describe, it } from "vitest";
import { runAgentDiscoveryHarness } from "../../scripts/agent_discovery_harness";

describe("agent discovery harness", () => {
  it("completes the handshake in mock mode", async () => {
    await runAgentDiscoveryHarness({ mode: "mock" });
  });
});
