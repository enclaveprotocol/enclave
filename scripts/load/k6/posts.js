import { sleep } from "k6";
import { authHeaders, baseUrl, requireEnv, sharedOptions, postJson } from "./helpers.js";

export const options = sharedOptions({
  vus: 10,
  duration: "30s",
  thresholds: {
    http_req_duration: ["p(95)<600"],
  },
});

const BASE_URL = baseUrl();
const POST_API_KEY = requireEnv("POST_API_KEY");
const SUBMOLT_SLUG = requireEnv("SUBMOLT_SLUG");

export default function posts() {
  const suffix = `${__VU}-${__ITER}-${Date.now()}`;
  const body = {
    submolt_slug: SUBMOLT_SLUG,
    title: `Load test post ${suffix}`,
    body: `Load test body ${suffix}`,
  };
  postJson(`${BASE_URL}/v1/posts`, body, { headers: authHeaders(POST_API_KEY) }, "posts.create");
  sleep(1);
}
