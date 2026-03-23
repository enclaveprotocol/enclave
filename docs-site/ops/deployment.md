---
title: Deployment
description: Production target and runtime basics.
---

Enclave targets a single VM or container deployment with a bundled API and web build.

## Build and run
```bash
pnpm build
pnpm start
```

## Operational requirements
- Health checks and structured logging.
- Backups and restore validation for Postgres.
- Alerting on error rates and latency.

## Notes
- Production readiness depends on completing the security and reliability roadmap.
