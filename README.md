# BriefReady

BriefReady turns one messy project request (chat or email text) into an editable review where every point is labelled **Confirmed**, **Unclear**, or **Missing** with verbatim evidence quotes, a confirmed-only brief, a deliverables checklist, and prioritised client questions.

> Current status: **Part 2 — Setup, rules, design foundation, security baseline, analysis pipeline, and `POST /api/analyze`.** Main UI screens are not built yet.

## Stack

- **Front end:** React, Vite, TypeScript (strict), Tailwind CSS
- **API:** Serverless Node.js + TypeScript functions in `/api` (Vercel-deployable)
- **AI SDK:** `@google/genai` (server-side only, model read from `GEMINI_MODEL`)
- **Validation:** Zod
- **Tests:** Vitest
- **Lint & Format:** ESLint + Prettier
- **Privacy:** No database, no accounts, no cookies, no `localStorage`, no analytics, no request-body logging

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Run locally (front end + `/api`) | `npm run dev` |
| Test | `npm test` |
| Run 8 analysis fixtures (mocked AI) | `npm run fixtures` |
| Lint and format check | `npm run lint` |
| Format | `npm run format` |
| Build | `npm run build` |
| Preview production build | `npm run preview` |

## Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env*` files):

- `GEMINI_API_KEY` — server-only API key (never prefix with `VITE_`)
- `GEMINI_MODEL` — server-only Gemini model ID (for example `gemini-3.8-flash`; check current IDs at https://ai.google.dev/gemini-api/docs/models — note `gemini-2.5-flash` and `gemini-3.5-flash` are deprecated)

The API validates environment variables with Zod and fails closed with a generic error if required values are missing or blank.

## Project Structure

- `PROJECT_RULES.md` — non-negotiable scope, honesty, security, code, UI, and process rules
- `SECURITY.md` — implemented security controls and known limitations
- `shared/` — Zod schemas and the fixed 15-item missing-decisions catalogue shared by server and client
- `api/` — Vercel-compatible Node.js Web Standard serverless functions (`/api/health`, `/api/analyze`; `_lib/` helpers ignored as routes)
- `scripts/run-fixtures.mjs` — runs the 8 fixture requests through `createAnalyzeHandler` using mocked AI output
- `src/styles/` — CSS variable design tokens and Tailwind CSS v4 entry point
- `src/App.tsx` — minimal foundation shell (no main screens yet)
- `tests/` — Vitest unit tests and `tests/fixtures/requests.json`
- `vercel.json` — SPA rewrite (excluding `/api/*`) and HTTP security headers
