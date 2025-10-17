# Repository Guidelines

## Project Structure & Module Organization
- Feature views live in `src/pages`, shared UI sits in `src/components`, and chat plumbing spans `src/manage`, `src/utils`, and `src/constants`.
- Styles belong in `src/styles` (Less + Tailwind tokens). Static assets reside in `public/` or `static/`.
- Serverless handlers for Vercel are under `api/`, while the local token proxy boots from `scripts/index.tsx`.
- Prefer co-locating Jest specs beside their subjects (e.g., `src/components/ChatDemo.test.tsx`) for fast discovery.

## Build, Test, and Development Commands
- `npm run dev` starts the webpack dev server and local proxy—default choice for day-to-day work.
- `npm run start:react` spins up the CRA server alone if you need to isolate React issues.
- `npm run build` emits the production bundle; `npm run build:react` is available when CRA tooling is required instead.
- `npm test` runs Jest + React Testing Library; execute before every PR.
- `npm run validate-config` prints masked Tencent credential status for pre-demo confidence.

## Coding Style & Naming Conventions
- Write React components in TypeScript with two-space indentation and shared types from `src/types`.
- Export components explicitly (`export const ChatDemo`) and keep component folders PascalCase with matching `.less` files.
- Use Tailwind utilities for light layout tweaks but prefer semantic Less classes for shared styles.
- Run `npx eslint src --ext .ts,.tsx` after structural changes to stay aligned with CRA defaults.

## Testing Guidelines
- Favor behavior-focused assertions via Jest + React Testing Library; avoid implementation checks.
- Name files `*.test.tsx` adjacent to the component under test.
- When touching chat flows, smoke test both websocket and SSE paths—`ChatDemo` UI plus proxy interactions in `scripts/index.tsx`.

## Commit & Pull Request Guidelines
- Follow Conventional Commits (`feat:`, `fix:`, etc.) and keep scopes short (<72 chars).
- PRs should outline changes, link issues, and attach before/after screenshots for UI diffs.
- Note which commands you ran (`npm run build`, `npm test`, etc.), call out config/env updates, and list any testing gaps for reviewers.

## Security & Configuration Tips
- Seed `.env.local` from `.env.example`, ensuring `TENCENT_SECRET_ID`, `TENCENT_SECRET_KEY`, and `TENCENT_APP_ID` are populated.
- Do not commit secrets or generated tokens; rely on Vercel environment variables for production.
- After credential tweaks, rerun `npm run validate-config` to confirm values load and remain masked in logs.
