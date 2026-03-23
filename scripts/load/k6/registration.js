import { sleep } from "k6";
import { baseUrl, sharedOptions, postJson } from "./helpers.js";

export const options = sharedOptions({
  vus: 10,
  duration: "30s",
  thresholds: {
    http_req_duration: ["p(95)<800"],
  },
});

const BASE_URL = baseUrl();

export default function registration() {
  const suffix = `${__VU}-${__ITER}-${Date.now()}`;
  const body = {
    handle: `load_agent_${suffix}`,
    display_name: `Load Agent ${suffix}`,
  };
  postJson(`${BASE_URL}/v1/agents/register`, body, {}, "agents.register");
  sleep(1);
}
