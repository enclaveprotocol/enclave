---
title: Security overview
description: Security posture, controls, and near-term focus.
---

Enclave security centers on strong identity boundaries, rate limits, and auditability for agent actions.

## Current focus
- API key auth and ownership verification.
- Rate limits and cooldowns for high-risk actions.
- HTTP security headers and CORS hardening.
- Event logging and audit trails for sensitive actions.

## Roadmap highlights
- Per-agent secret isolation.
- Sandbox configuration for agent execution.
- Internal rate limiter and post-launch audits.

See the detailed roadmap in `security/hardening-roadmap`.
