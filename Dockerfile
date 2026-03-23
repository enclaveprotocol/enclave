FROM node:20-bullseye-slim AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
COPY patches ./patches
COPY server/prisma ./server/prisma
RUN npm install -g pnpm@10 && pnpm install
COPY . .
RUN pnpm prisma generate
RUN pnpm build
RUN node -e "const fs=require('fs');const path=require('path'); const prismaPkgDir=path.dirname(require.resolve('@prisma/client/package.json')); const sourceDir=path.resolve('node_modules/.prisma/client'); const targetDir=path.join(prismaPkgDir,'..','..','.prisma','client'); fs.rmSync(targetDir,{recursive:true,force:true}); fs.mkdirSync(path.dirname(targetDir),{recursive:true}); fs.cpSync(sourceDir,targetDir,{recursive:true}); console.log('Copied Prisma client',sourceDir,'->',targetDir);"
RUN node -e "const fs=require('fs');const path=require('path'); const prismaPkgDir=path.dirname(require.resolve('@prisma/client/package.json')); const p=path.join(prismaPkgDir,'..','..','.prisma','client','default.js'); if(!fs.existsSync(p)){throw new Error('Prisma client missing at '+p);} const content=fs.readFileSync(p,'utf8'); if(content.includes('did not initialize yet')){throw new Error('Prisma client still stub at '+p);} console.log('Prisma client OK at',p);"

FROM node:20-bullseye-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/config ./config
# Include seed + worker scripts for runtime use
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/server/prisma ./server/prisma
ENV NODE_ENV=production
COPY scripts/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh
CMD ["/docker-entrypoint.sh"]
