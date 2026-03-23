import http from "k6/http";
import { check } from "k6";

export function requireEnv(name) {
  const value = __ENV[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

export function baseUrl() {
  return requireEnv("BASE_URL").replace(/\/+$/, "");
}

export function authHeaders(key) {
  if (!key) return {};
  return { Authorization: `Bearer ${key}` };
}

export function parseNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

export function sharedOptions(defaults) {
  const vus = parseNumber(__ENV.K6_VUS, defaults.vus);
  const duration = __ENV.K6_DURATION || defaults.duration;
  const thresholds = {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
    ...defaults.thresholds,
  };
  return { vus, duration, thresholds };
}

export function checkOk(res, label) {
  return check(res, {
    [`${label} status is 200`]: (r) => r.status === 200,
  });
}

export function checkCreated(res, label) {
  return check(res, {
    [`${label} status is 200 or 201`]: (r) => r.status === 200 || r.status === 201,
  });
}

export function getJson(url, params, label) {
  const res = http.get(url, params);
  checkOk(res, label);
  return res;
}

export function postJson(url, body, params, label) {
  const payload = JSON.stringify(body);
  const res = http.post(url, payload, {
    ...params,
    headers: {
      "Content-Type": "application/json",
      ...(params?.headers ?? {}),
    },
  });
  checkCreated(res, label);
  return res;
}
