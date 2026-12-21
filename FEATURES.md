# Features Status

Honest inventory of BriefReady features and where each lives.

| Feature | Status | Location | Notes |
| --- | --- | --- | --- |
| Project rules & scope contract | Implemented | `PROJECT_RULES.md` | Verbatim rules governing scope, honesty, security, code, UI, and process |
| Design tokens (light/dark, WCAG AA contrast, system fonts, reduced motion) | Implemented | `src/styles/tokens.css`, `src/styles/index.css` | Exact brand/status hex tokens paired with AA+ text tokens; visual check in browser pending |
| Fixed 15-item missing-decisions catalogue | Implemented | `shared/catalogue.ts` | Prevents invented gap labels |
| Shared strict Zod schemas (request, item, AI output, response) | Implemented | `shared/schemas.ts` | Enforces quotes/offsets on Confirmed/Unclear and `null` quote on Missing |
| Server env validation (fail-closed, no secret leakage) | Implemented | `api/_lib/env.ts`, `api/health.ts` | Throws generic `ServerConfigError` |
| Control-character normaliser with original offset map | Implemented | `api/_lib/normalise.ts` | Keeps original text intact for quotes and display |
| Deterministic rules engine (vague terms + literal counts/dates/money) | Implemented | `api/_lib/rules.ts` | No AI required; flags subjective terms and literal patterns |
| Tolerant substring quote matcher | Implemented | `api/_lib/matcher.ts` | Case-insensitive, collapsed whitespace, smart quotes normalised |
| Gemini API client (`@google/genai`, timeout, 1 retry, delimiters) | Partial | `api/_lib/gemini.ts` | Unit-tested with mocked SDK; live Gemini API call not verified in this environment |
| Quote validator, deduplicator, sanitiser & 60-item cap | Implemented | `api/_lib/validator.ts`, `api/_lib/sanitise.ts` | Drops unmatched quotes, counts `droppedItems`, builds Missing only from `not_stated` |
| Rules-only fallback when AI fails | Implemented | `api/_lib/validator.ts`, `api/analyze.ts` | Returns `aiUsed: false`, warning banner, zero guessed Missing items |
| Best-effort per-IP rate limiting (10/min, 100/day) | Partial | `api/_lib/rateLimit.ts` | In-memory only; serverless instances do not share memory |
| `POST /api/analyze` endpoint (same-origin, JSON, 20 KB cap, 405/403/413/415/429/503) | Implemented | `api/analyze.ts` | No production mock switch; live Vercel runtime not verified yet |
| Security headers & SPA rewrite config | Implemented | `vercel.json`, `api/_lib/http.ts` | Verified locally with `curl.exe -I`; live Vercel header check pending |
| Request input form, 8,000-char counter, audience chips, 4 example samples | Implemented | `src/components/RequestInput.tsx`, `src/data/examples.ts` | Keyboard-operable menu; browser walkthrough pending |
| Summary count filters (`Confirmed`, `Unclear`, `Missing`) | Implemented | `src/components/ResultsWorkbench.tsx` | Toggleable filter pills with `aria-pressed` |
| Side-by-side highlighted request & review item list | Implemented | `src/components/ResultsWorkbench.tsx`, `src/lib/highlights.ts` | Pure React text segments (zero `dangerouslySetInnerHTML`); interactive scroll/focus |
| Inline item editing, label change requiring answer for Confirmed, manual add, delete with Undo | Implemented | `src/components/ResultsWorkbench.tsx` | Preserves original quote and tags `Added by you` / `Edited` |
| 5-phase readiness panel (`Discovery`, `Content`, `Build`, `Review`, `Delivery`) | Implemented | `src/components/ReadinessPanel.tsx`, `src/lib/readiness.ts` | Basic Ready/Blocked view; Round 3 change indicators intentionally not built |
| Editable confirmed-only brief & deliverables checklist (`Reset`, `Copy brief`) | Implemented | `src/components/BriefAndChecklist.tsx`, `src/lib/brief.ts`, `src/lib/clipboard.ts` | Unclear/Missing strictly placed under `To be confirmed` |
| Prioritised audience-aware questions (`Blocker`, `Important`, `Nice to have`, edit, reorder, copy) | Implemented | `src/components/QuestionsPanel.tsx`, `src/lib/questions.ts` | Client, teammate, manager, and neutral template sets |
| 8 messy request fixtures & runner script | Implemented | `tests/fixtures/requests.json`, `scripts/run-fixtures.mjs` | Executed with mocked AI output (`npm run fixtures`) |
| Unit & XSS inert-rendering tests | Implemented | `tests/*.test.ts` | Vitest suite (including `react-dom/server` XSS escaping test) |
| Automated accessibility audit (e.g. axe in browser) | Not implemented | — | `axe` and Chrome remote debugging unavailable in this environment |
| Live Vercel deployment verification | Not implemented | — | Deployment and live testing intentionally left to the user |
| Round 3 readiness change indicators | Not implemented | — | Explicitly deferred beyond this part |
| Shared/distributed rate limiting store | Not implemented | — | Out of scope (no database/Redis allowed by project rules) |
| Login, accounts, admin, persistence, uploads, payments, email, analytics | Not implemented | — | Explicitly forbidden by `PROJECT_RULES.md` |
