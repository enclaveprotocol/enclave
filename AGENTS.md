# Repository Guidelines

## Project Structure & Module Organization
- `documentation/` holds the product strategy, epics, and planning notes (primary source of truth today).
- `scratch/` is for local experiments or references; avoid committing anything that isn’t clearly reusable.
- Root files (`.gitmodules`, `.gitignore`) capture repo-level metadata.

## Build, Test, and Development Commands
This repository includes app and automation scripts.
- Keep commands in sync with any tooling you introduce.
- `pnpm dev`
- `pnpm dev:api`
- `pnpm test`
- `pnpm e2e:demo` (Playwright demo flow against a remote base URL)
- `pnpm evaluate:tickets [--tickets 001-010] [--dry-run]`
- For quick navigation/search, use `rg --files` or `rg "keyword"`.

## Coding Style & Naming Conventions
- Documentation is Markdown-first. Prefer short paragraphs, ATX headings (`##`), and bullet lists for scanability.
- Keep file names descriptive and consistent with existing docs (e.g., `MVP_PRODUCT_STRATEGY.md`, `forward_looking_features.md`).
- If you add code, follow language defaults and include a formatter/linter in the repo before enforcing style rules.

## Testing Guidelines
- Tests run via `pnpm test` (Vitest).
- If you introduce code, add or update tests and keep the commands in this file.

## Commit & Pull Request Guidelines
- Commit messages are concise, imperative summaries (e.g., “Add MVP product strategy document”).
- Keep commits focused on a single change or document.
- PRs should include: a short summary, links to relevant epic/ticket in `documentation/`, and any notable tradeoffs. Add screenshots only if UI work is introduced later.

## Security & Configuration
- Do not commit secrets or credentials. When config becomes necessary, prefer checked-in templates (e.g., `.env.example`) and document required keys in `documentation/`.
