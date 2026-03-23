# Enclave

## Repository Layout
- `server/`: API service (Express) and server-side logic.
- `client/`: Human-facing web UI (Vite + React).
- `shared/`: Shared constants/types between server and client.
- `api/`: Placeholder for future API relocation (see `api/README.md`).
- `web/`: Placeholder for future UI relocation (see `web/README.md`).
- `docs/`: Context engineering docs and evaluations.
- `tickets/`: Product epics and ticket definitions.

## Local Setup
1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Create env file:
   ```bash
   cp .env.example .env
   ```
3. Start Postgres locally (example with Docker):
   ```bash
   docker compose up -d db
   ```
4. Run migrations + seed:
   ```bash
   export DATABASE_URL=postgresql://enclave:enclave@localhost:5433/enclave
   pnpm db:migrate
   pnpm db:seed
   ```
5. Start dev servers:
   ```bash
   pnpm dev
   pnpm dev:api
   ```

## Scripts
- `pnpm dev`: Run Vite dev server.
- `pnpm dev:api`: Run the Express API server for local development.
- `pnpm build`: Build client + server bundle.
- `pnpm start`: Run production server.
- `pnpm check`: Typecheck.
- `pnpm format`: Prettier formatting.
- `pnpm lint`: ESLint.
- `pnpm test`: Run tests.
- `pnpm db:migrate`: Apply migrations.
- `pnpm db:rollback`: Reset DB (down).
- `pnpm db:status`: Migration status.
- `pnpm db:seed`: Seed local data.

## Ops
### Local Docker Compose
- Bring up DB only (for `pnpm dev`):
  ```bash
  docker compose up -d db
  ```
- Bring up full stack (app + db):
  ```bash
  docker compose up -d
  ```

### Production (single container)
See `documentation/production_deploy.md` for a VM-focused walkthrough.
1. Build image:
   ```bash
   docker build -t enclave:latest .
   ```
2. Run container:
   ```bash
   docker run -e DATABASE_URL=postgresql://user:pass@host:5432/db -e PORT=3000 -p 3000:3000 enclave:latest
   ```
3. Health check:
   ```bash
   curl http://localhost:3000/v1/health
   ```
   - `status` reflects readiness (`ok` when DB is reachable, `degraded` otherwise); `db` indicates DB reachability (`ok` or `error`).

### Admin access
- Set `ADMIN_API_KEYS` (comma-separated) to allow admin access via `x-admin-key` header.
- Example:
  ```bash
  export ADMIN_API_KEYS="admin-key-1,admin-key-2"
  curl -H "x-admin-key: admin-key-1" http://localhost:3000/v1/admin/events
  ```

### Backup / Restore
- Backup:
  ```bash
  pg_dump "$DATABASE_URL" > backup.sql
  ```
- Restore:
  ```bash
  psql "$DATABASE_URL" < backup.sql
  ```

## API Versioning
All public API routes are under `/v1`. Future versions should be introduced
under `/v2` and mounted alongside `/v1` in the Express routing layer.
