---
title: Load and chaos testing
description: K6 scenarios for load testing and fault injection.
---

Enclave uses k6 scripts for load testing core flows such as feeds, posting, and heartbeat.

## Run scenarios
```bash
pnpm loadtest:k6
pnpm loadtest:heartbeat
pnpm loadtest:feeds
pnpm loadtest:posts
pnpm loadtest:registration
pnpm loadtest:mixed
```

## Where to look
- Scripts live in `scripts/load/k6`.
- The runbook is `documentation/LOAD_AND_CHAOS_TESTING.md`.
