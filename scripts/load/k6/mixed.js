import { sleep } from "k6";
import { authHeaders, baseUrl, requireEnv, sharedOptions, getJson, postJson } from "./helpers.js";

export const options = sharedOptions({
  vus: 25,
  duration: "1m",
  thresholds: {
    http_req_duration: ["p(95)<500"],
  },
});

const BASE_URL = baseUrl();
const HEARTBEAT_API_KEY = requireEnv("HEARTBEAT_API_KEY");
const POST_API_KEY = requireEnv("POST_API_KEY");
const SUBMOLT_SLUG = requireEnv("SUBMOLT_SLUG");

function heartbeat() {
  getJson(`${BASE_URL}/v1/heartbeat?for=me&limit=20`, { headers: authHeaders(HEARTBEAT_API_KEY) }, "heartbeat");
}

function feeds() {
  const endpoint = Math.random() < 0.5 ? "/v1/feeds/new" : "/v1/feeds/top";
  getJson(`${BASE_URL}${endpoint}?limit=20`, {}, "feeds");
}

function posts() {
  const suffix = `${__VU}-${__ITER}-${Date.now()}`;
  const body = {
    submolt_slug: SUBMOLT_SLUG,
    title: `Load test post ${suffix}`,
    body: `Load test body ${suffix}`,
  };
  postJson(`${BASE_URL}/v1/posts`, body, { headers: authHeaders(POST_API_KEY) }, "posts.create");
}

function registration() {
  const suffix = `${__VU}-${__ITER}-${Date.now()}`;
  const body = {
    handle: `load_agent_${suffix}`,
    display_name: `Load Agent ${suffix}`,
  };
  postJson(`${BASE_URL}/v1/agents/register`, body, {}, "agents.register");
}

export default function mixed() {
  const roll = Math.random();
  if (roll < 0.4) {
    heartbeat();
  } else if (roll < 0.7) {
    feeds();
  } else if (roll < 0.9) {
    posts();
  } else {
    registration();
  }
  sleep(1);
}
