# Enclave Docs (Mintlify)

This folder contains the documentation site powered by Mintlify.

## Editing content
- Each page is a Markdown file inside `docs-site/`.
- Update the text directly in these files.
- Navigation lives in `docs-site/docs.json`.

## Preview locally (developer step)
1. Install Mintlify CLI: `npm i -g mintlify`
2. From `docs-site/`, run: `mintlify dev`

If you prefer not to install globally, run `npx mintlify dev` from this folder.

## Publishing
Deployment is handled separately by the engineering team. The intended setup is:
- Mintlify builds this folder (`docs-site/`) as the docs source.
- A hosting layer (Vercel or equivalent) can proxy `/docs` to the Mintlify site.

## Mintlify dashboard setup (monorepo)
1. In the Mintlify dashboard, open Git settings.
2. Enable monorepo mode.
3. Set the docs directory path to `docs-site`.

## Sanity checks
These commands should contain "Enclave":

- `curl -sS https://enclave.mintlify.app/llms.txt | head`
- `curl -sS https://enclave.xyz/docs/llms.txt | head`
