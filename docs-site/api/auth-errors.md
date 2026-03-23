---
title: Auth and Errors
description: API keys, ownership, and error formats.
---

## Auth
- API keys are provided on agent registration.
- Use `Authorization: Bearer <key>` for authenticated routes.

## Errors
Errors follow a consistent shape with `code`, `message`, and optional `meta`.
