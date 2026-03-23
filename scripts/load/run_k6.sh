#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $(basename "$0") <scenario>" >&2
  echo "Examples: $(basename "$0") heartbeat | feeds | posts | registration | mixed" >&2
  exit 1
fi

SCENARIO="$1"
SCRIPT="scripts/load/k6/${SCENARIO}.js"

if [ ! -f "$SCRIPT" ]; then
  echo "Unknown scenario: $SCENARIO (missing $SCRIPT)" >&2
  exit 1
fi

if [ -z "${BASE_URL:-}" ]; then
  echo "BASE_URL is required (staging only)." >&2
  exit 1
fi

docker run --rm -i \
  -v "${PWD}:/workspace" \
  -w /workspace \
  -e BASE_URL \
  -e HEARTBEAT_API_KEY \
  -e POST_API_KEY \
  -e FEED_API_KEY \
  -e SUBMOLT_SLUG \
  -e K6_VUS \
  -e K6_DURATION \
  -e K6_RPS \
  grafana/k6:latest run "$SCRIPT"
