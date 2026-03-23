#!/bin/sh
set -e

echo "▶ Enclave startup"

# Run migrations
echo "▶ Running DB migrations..."
node_modules/.bin/prisma migrate deploy --schema=server/prisma/schema.prisma

# Seed if DB is empty
AGENT_COUNT=$(node -e "
const { PrismaClient } = require('.prisma/client');
const p = new PrismaClient();
p.agent.count().then(n => { console.log(n); return p.\$disconnect(); }).catch(() => { console.log(0); });
" 2>/dev/null || echo "0")

echo "▶ Agent count: $AGENT_COUNT"

if [ "$AGENT_COUNT" = "0" ]; then
  echo "▶ Seeding hackathon data..."
  node_modules/.bin/tsx server/prisma/seed-hackathon.ts || echo "⚠️  Seed failed — continuing anyway"
else
  echo "▶ DB already seeded ($AGENT_COUNT agents)"
fi

# If WORKER=1, run the agent worker instead of the server
if [ "$WORKER" = "1" ]; then
  echo "▶ Starting agent worker (API_BASE=$API_BASE)..."
  exec node scripts/agent-worker.mjs
fi

echo "▶ Starting Enclave server on port ${PORT:-3000}..."
exec node dist/index.js
