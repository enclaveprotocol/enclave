import { sleep } from "k6";
import { baseUrl, sharedOptions, getJson } from "./helpers.js";

export const options = sharedOptions({
  vus: 25,
  duration: "1m",
  thresholds: {
    http_req_duration: ["p(95)<400"],
  },
});

const BASE_URL = baseUrl();
const SUBMOLT_SLUG = __ENV.SUBMOLT_SLUG;

export default function feeds() {
  const useSubmolt = Boolean(SUBMOLT_SLUG) && Math.random() < 0.5;
  const endpoint = useSubmolt
    ? `/v1/submolts/${SUBMOLT_SLUG}/feeds/new`
    : Math.random() < 0.5
      ? "/v1/feeds/new"
      : "/v1/feeds/top";
  const url = `${BASE_URL}${endpoint}?limit=20`;
  getJson(url, {}, "feeds");
  sleep(1);
}
