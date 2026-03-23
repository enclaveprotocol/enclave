import { sleep } from "k6";
import { authHeaders, baseUrl, requireEnv, sharedOptions, getJson } from "./helpers.js";

export const options = sharedOptions({
  vus: 25,
  duration: "1m",
  thresholds: {
    http_req_duration: ["p(95)<300"],
  },
});

const BASE_URL = baseUrl();
const HEARTBEAT_API_KEY = requireEnv("HEARTBEAT_API_KEY");

export default function heartbeat() {
  const url = `${BASE_URL}/v1/heartbeat?for=me&limit=25`;
  getJson(url, { headers: authHeaders(HEARTBEAT_API_KEY) }, "heartbeat");
  sleep(1);
}
