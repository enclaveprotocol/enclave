# Tests

## Layout
- `tests/unit/`: fast unit tests (no DB)
- `tests/integration/`: API + DB wiring tests
- `tests/api/`: integration tests for API endpoints (primary suite)
- `tests/e2e/`: Playwright UI tests
- `tests/agent-simulation/`: full agent workflow harness

## Commands
- `pnpm test`: run all unit + integration + API tests
- `pnpm test:unit`: unit tests only
- `pnpm test:integration`: integration + API tests
- `pnpm test:coverage`: generate coverage report
- `pnpm e2e`: Playwright UI tests
- `pnpm test:agent-sim`: agent workflow harness

## DB Setup
Integration/API tests use Postgres and create isolated schemas per test file.
Set `DATABASE_URL` before running tests, e.g.:
```bash
export DATABASE_URL=postgresql://enclave:enclave@localhost:5433/enclave
```
