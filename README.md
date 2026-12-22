# BriefReady

BriefReady turns one messy project request (chat or email text) into an editable review where every point is labelled **Confirmed**, **Unclear**, or **Missing** with verbatim evidence quotes, a confirmed-only editable brief, a deliverables checklist, and prioritised client questions.

> **Core rule:** Never present an assumption as a fact. Confirmed and Unclear items must quote the original request verbatim; Missing items have no quote and are drawn only from a fixed 15-item decision catalogue.

## How to Run Locally

1. **Install pinned dependencies:**
   ```powershell
   npm install
   ```
2. **Create `.env.local`** from `.env.example` (never commit `.env.local`):
   ```powershell
   Copy-Item .env.example .env.local
   ```
   Set these server-only variables in `.env.local` (never prefix with `VITE_`):
   - `GEMINI_API_KEY` — Google AI Studio API key
   - `GEMINI_MODEL` — supported Gemini model ID (for example `gemini-3.8-flash`; verify current IDs at https://ai.google.dev/gemini-api/docs/models)
3. **Start front end and `/api` together:**
   ```powershell
   npm run dev
   ```
   Open `http://localhost:5173`.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Run locally (front end + `/api`) | `npm run dev` |
| Run unit & XSS tests | `npm test` |
| Run 8 analysis fixtures (mocked AI) | `npm run fixtures` |
| Check live AI config & model | `npm run check:ai` |
| Lint and format check | `npm run lint` |
| Format code | `npm run format` |
| Typecheck + production build | `npm run build` |
| Preview static `dist/` build (no `/api`) | `npm run preview` |

## Architecture

```mermaid
flowchart LR
  User["User (Browser)"] --> UI["React + Vite SPA\n(src/)"]
  UI -->|"POST /api/analyze\n(same-origin JSON, <= 20 KB)"| API["Vercel Node.js Function\napi/analyze.ts"]
  API --> Guards["Same-origin, Rate limit,\nContent-Type, Zod schema"]
  Guards --> Rules["Normalise + Rules Engine\n(api/_lib/rules.ts)"]
  Guards --> Gemini["Google Gemini API\n(@google/genai, 20s timeout, 1 retry)"]
  Rules --> Validator["Quote Offset Matcher & Validator\n(api/_lib/validator.ts)"]
  Gemini --> Validator
  Validator -->|"items[] + meta"| UI
  UI --> State["In-memory React state\n(highlights, readiness, brief, questions)"]
```

- **Routes:** Single-page app (`/`). No login, admin, settings, or secondary pages.
- **API endpoints:** `GET /api/health` (env fail-closed check) and `POST /api/analyze` (analysis pipeline). All helpers under `api/_lib/` use the `_` prefix so Vercel ignores them as routes.

## Main Technical Decisions

- **Pure, deterministic trust boundary:** Quotes from Gemini are matched against the original request (`exact`, then tolerant case/whitespace/smart-quote match). Unmatched quotes are dropped and counted in `meta.droppedItems`. `Missing` items come strictly from the fixed 15-item catalogue (`shared/catalogue.ts`).
- **Safe fallback:** On runtime AI failure (timeout, 5xx, invalid JSON, network error), `/api/analyze` returns rules-only items with `meta.aiUsed: false` and a warning that missing decisions could not be determined.
- **No production mock switch:** Test doubles are injected only via `createAnalyzeHandler(deps)` inside tests and `scripts/run-fixtures.mjs`.
- **Single-command local dev without extra deps:** A dev-only Vite middleware plugin (`apply: 'serve'`) in `vite.config.ts` routes `/api/health` and `/api/analyze` on the same origin as the SPA and is omitted from production builds.
- **Zero-storage privacy & no live learning:** No database, cookies, `localStorage`, `sessionStorage`, analytics, or request-body logging. Few-shot examples in `src/server/analysis/examples.ts` are static developer-written samples; **nothing learns from live users** and pasted text is never logged, stored, or reused.
- **Project-type applicability:** `shared/catalogue.ts` maps each `projectType` (`website`, `web_app`, `mobile_app`, `branding_logo`, `data_dashboard`, `automation`, `other`) to applicable catalogue decisions so irrelevant gaps are excluded from Missing items.
- **Explicit `.js` ESM imports in `api/` and `shared/`:** Required for Node.js ESM (`"type": "module"`) on Vercel.
- **Design tokens & status contract:** CSS custom properties (`src/styles/tokens.css`) with light/dark `prefers-color-scheme`, WCAG AA+ semantic text/background pairings, system font stack (no external fonts/CDNs), and icon + text label on every status.

## APIs, AI Model, Libraries & External Services

| Name | Version / ID | Kind | Purpose |
| --- | --- | --- | --- |
| Google Gemini API | Configured via `GEMINI_MODEL` (e.g. `gemini-3.8-flash`) | External AI service | Extracts candidate factual/unclear items and classifies the 15-decision catalogue |
| `@google/genai` | `3.12.0` | Runtime library (server only) | Official Google Gemini API SDK |
| `react` / `react-dom` | `19.3.1` | Runtime library | UI rendering (plain text nodes, zero `dangerouslySetInnerHTML`) |
| `zod` | `4.6.7` | Runtime library | Shared request, response, env, and AI output validation |
| `vite` | `8.4.5` | Build / dev tool | Bundler and same-origin local dev server |
| `@vitejs/plugin-react` | `6.3.1` | Build plugin | React JSX & Fast Refresh |
| `tailwindcss` / `@tailwindcss/vite` | `4.3.5` | Styling tool | Utility CSS wired to semantic CSS-variable tokens |
| `typescript` | `6.0.3` | Compiler | Strict type checking (pinned `<6.1.0` for `typescript-eslint`) |
| `vitest` | `5.1.2` | Test runner | Unit, XSS, API handler, and fixture tests |
| `eslint` | `10.17.0` | Linter | Static checks (`no-explicit-any`, `no-eval`, hooks, refresh) |
| `@eslint/js` | `10.0.1` | ESLint config | Core recommended JS rules |
| `typescript-eslint` | `8.76.0` | ESLint config | Strict TypeScript lint rules |
| `eslint-plugin-react-hooks` | `7.1.1` | ESLint plugin | React Hooks rules |
| `eslint-plugin-react-refresh` | `0.5.8` | ESLint plugin | Vite React Refresh boundary rules |
| `eslint-config-prettier` | `10.2.0` | ESLint config | Disables formatting rules conflicting with Prettier |
| `globals` | `17.15.0` | ESLint config | Browser and Node global definitions |
| `prettier` | `3.10.3` | Formatter | Consistent code formatting |
| `@types/node` | `26.6.12` | Type definitions | Node.js types for `/api` and config files |
| `@types/react` | `19.3.4` | Type definitions | React TypeScript types |
| `@types/react-dom` | `19.3.0` | Type definitions | React DOM TypeScript types |
| Vercel (target host) | — | Hosting platform | Serves static `dist/` SPA, `/api/*` Node functions, and `vercel.json` headers |

## Vercel Deployment Steps

Required Vercel environment variables (**names only**, mark as **Secret**):
- `GEMINI_API_KEY`
- `GEMINI_MODEL`

Steps:
1. Push the repository to GitHub (confirm `.env.local` is not tracked).
2. Import the repository at https://vercel.com/new.
3. Confirm Framework Preset is **Vite**, Build Command is `npm run build`, Output Directory is `dist`.
4. Add `GEMINI_API_KEY` and `GEMINI_MODEL` under **Project Settings → Environment Variables** (Production and Preview, type Secret).
5. Deploy, then verify headers with `curl.exe -sS -D - -o NUL https://<your-project>.vercel.app`, health with `curl.exe -i https://<your-project>.vercel.app/api/health`, and run an example in the UI while checking DevTools Console for zero CSP violations.

## Security Summary

See [SECURITY.md](file:///e:/SOFTWARE%20PROJECTS/BriefReady-V1/SECURITY.md) for the full audit, fixes, evidence, residual risks, and `NOT VERIFIED` items. Highlights: server-only API keys, fail-closed Zod env validation, strict 20 KB JSON schema validation, same-origin enforcement with no wildcard CORS, quote-offset hallucination dropping, HTML sanitisation and inert React text rendering, strict `vercel.json` CSP (`style-src 'self'`, no `'unsafe-inline'`), zero browser storage, and `npm audit` reporting 0 vulnerabilities.

## Known Limitations

- In-memory per-IP rate limiting (`10`/min, `100`/day) is per serverless instance and resets on cold starts.
- Pasted text is transmitted to the Google Gemini API; do not paste confidential secrets or personal data.
- No live Gemini or live Vercel deployment check has been executed from this automated environment.
- No authentication, persistence, team collaboration, or export files (copy-to-clipboard only).
- Automated `axe` and interactive browser checks could not run in this environment (see `SECURITY.md`).

## Team Contributions

- **[Member Name 1]:** _Placeholder — e.g., product scope, prompt engineering, fixture curation._
- **[Member Name 2]:** _Placeholder — e.g., backend pipeline, quote validator, security baseline._
- **[Member Name 3]:** _Placeholder — e.g., UI design tokens, workbench interactions, accessibility review._
- **[Member Name 4]:** _Placeholder — e.g., testing, documentation, demo & deployment._
