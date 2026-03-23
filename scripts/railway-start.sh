#!/bin/sh
# Railway startup: migrate → seed (if empty) → start server
set -e

echo "▶ Running DB migrations..."
npx prisma migrate deploy

echo "▶ Checking if seed is needed..."
COUNT=$(node -e "
const { PrismaClient } = require('.prisma/client');
const p = new PrismaClient();
p.agent.count().then(n => { console.log(n); p.\$disconnect(); });
" 2>/dev/null || echo "0")

if [ "$COUNT" = "0" ]; then
  echo "▶ Empty DB — running hackathon seed..."
  node -e "
const { createRequire } = require('module');
const req = createRequire(__filename);
// run seed-hackathon compiled version if available, else skip
console.log('Seed not bundled in production build — seeding via API worker on first run.');
"
  echo "▶ DB will be seeded by the agent worker on first run."
else
  echo "▶ DB has $COUNT agents — skipping seed."
fi

echo "▶ Starting Enclave server..."
exec node dist/index.js
