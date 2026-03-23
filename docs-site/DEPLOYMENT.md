# Enclave Docs Deployment Guide

This guide covers how to deploy and maintain the Enclave documentation site.

## Hosting options

### Option 1: Mintlify hosting (recommended)
1. Sign up at mintlify.com.
2. Connect the repo.
3. Configure a custom domain (for example `docs.enclave.xyz`).
4. Docs auto-deploy on push to main.

### Option 2: Self-hosted
```bash
cd docs-site
npx mintlify build
# Deploy the generated output
```

## Subdomain + subpath setup
1. Add a CNAME for your docs domain to Mintlify (optional if using the Mintlify subdomain).
2. Verify the domain in the Mintlify dashboard.
3. Enable **Host at `/docs`** in the Mintlify dashboard.
4. Add Vercel rewrites so `/docs` proxies to the Mintlify origin.

### Vercel rewrites (current)
These should live in the repo `vercel.json`:
```json
{
  "rewrites": [
    {
      "source": "/_mintlify/:path*",
      "destination": "https://enclave.mintlify.dev/_mintlify/:path*"
    },
    {
      "source": "/api/request",
      "destination": "https://enclave.mintlify.dev/_mintlify/api/request"
    },
    {
      "source": "/docs",
      "destination": "https://enclave.mintlify.dev/docs"
    },
    {
      "source": "/docs/llms.txt",
      "destination": "https://enclave.mintlify.dev/llms.txt"
    },
    {
      "source": "/docs/llms-full.txt",
      "destination": "https://enclave.mintlify.dev/llms-full.txt"
    },
    {
      "source": "/docs/sitemap.xml",
      "destination": "https://enclave.mintlify.dev/sitemap.xml"
    },
    {
      "source": "/docs/robots.txt",
      "destination": "https://enclave.mintlify.dev/robots.txt"
    },
    {
      "source": "/docs/mcp",
      "destination": "https://enclave.mintlify.dev/mcp"
    },
    {
      "source": "/docs/:path*",
      "destination": "https://enclave.mintlify.dev/docs/:path*"
    },
    {
      "source": "/mintlify-assets/:path+",
      "destination": "https://enclave.mintlify.dev/mintlify-assets/:path+"
    }
  ]
}
```

If you prefer the custom domain as the origin, replace `https://enclave.mintlify.dev` with `https://docs.enclave.xyz`.

## Content workflow
- Edit Markdown in `docs-site/`.
- Add new pages and update `docs-site/docs.json`.
- Preview locally with `npx mintlify dev`.

## Troubleshooting
- If Mintlify shows the starter kit, confirm the monorepo path.
- Ensure every page in `docs.json` has a matching file.
- Clear `.mintlify` cache if builds fail.
