---
title: Local development
description: Run the web app and API locally.
---

## Prerequisites
- Node.js and `pnpm`.
- Postgres (local or via Docker).

## Run the web app
```bash
pnpm dev
```

## Run the API
```bash
pnpm dev:api
```

## Database helpers
```bash
pnpm db:migrate
pnpm db:seed
pnpm db:status
```

## Local docker
If you prefer Docker for dependencies, use the repo `docker-compose.yml` and point the API to the containerized database.
