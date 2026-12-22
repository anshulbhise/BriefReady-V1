# Security Notes & Audit Log

This document records what was audited, fixed, and verified in BriefReady, alongside residual risks and unverified items. **It does not claim the application is completely secure.**

## What Was Checked

1. **Secrets & git history:** Verified `.env` and `.env.local` are ignored via `.gitignore`, only `.env.example` is tracked, and scanned all 4 commits via `git log --all -p` for key patterns (`AIza...`, `sk-...`, GitHub tokens, AWS keys, private keys, assigned `GEMINI_API_KEY` values). Only 2 dummy test strings in `tests/env.test.ts` matched (`test-key-value`). Searched `dist/assets/*.js` for `GEMINI_API_KEY`, `GEMINI_MODEL`, `AIza`, `@google/genai`, `GoogleGenAI`, `SYSTEM_INSTRUCTION`, `sourceMappingURL`, and `untrusted_project_request` — all `False`. No key rotation needed.
2. **Forbidden surfaces:** Verified no login, signup, accounts, admin routes, databases, password handling, file uploads, payments, email sending, analytics, or `localStorage`/`sessionStorage`/`indexedDB`/`document.cookie` calls exist in `src/`, `api/`, `shared/`, `index.html`, or `vite.config.ts`. Only two API endpoints exist: `GET /api/health` and `POST /api/analyze`. No `public/` directory exists.
3. **Input handling & XSS:** Searched `src/`, `api/`, `shared/`, `index.html`, and `vite.config.ts` for `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, and `document.write` — zero code usages (one JSDoc comment in `src/lib/highlights.ts` mentions `dangerouslySetInnerHTML`). Confirmed `style={` count in `src/` is `0`. Added `tests/xss.test.ts` sending `<script>`/`<img onerror>`/`<svg onload>` payloads in both pasted text and mocked AI output, confirming server sanitisation strips tags from `title`/`reason` and React's `renderToStaticMarkup` HTML-escapes every angle bracket in rendered markup.
4. **API defenses:** Verified `POST /api/analyze` enforces `POST`-only (`405`, `Allow: POST`), same-origin checks (`403` on mismatched/`null`/malformed `Origin`), no wildcard CORS headers (`Access-Control-Allow-Origin` absent), `application/json` required (`415`), streaming 20 KB body byte limit (`413`), strict Zod validation rejecting unknown fields (`400`), fail-closed env validation (`503`), per-IP in-memory rate limiting (`429` with `Retry-After`), 20s timeout via `AbortController`, 1 retry on invalid JSON or 5xx `ApiError`, and generic error responses with no stack traces or upstream provider text.
5. **Headers & built output:** Served `dist/` locally with the exact header rules from `vercel.json` and probed with `curl.exe -I`, confirming:
   - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: no-referrer`
   - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
   - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
   - `X-Frame-Options: DENY`
   Confirmed `dist/` contains only `dist/index.html`, `dist/assets/*.css`, and `dist/assets/*.js` (0 `.map` files, no `.env`, `.git`, fixtures, or source files; no inline `<script>` or `<style>` in `dist/index.html`). No `console.*` calls exist in `src/`, `api/`, or `shared/`.
6. **Prompt injection:** Verified via `tests/gemini.test.ts` (delimiter neutralisation + system instruction checks) and the `prompt-injection` fixture in `npm run fixtures` (mocked AI hallucination dropped, `droppedItems: 1`, `confirmed: 0`, `unclear: 3`, `missing: 12`).
7. **Dependencies & install scripts:** Ran `npm audit` (`found 0 vulnerabilities`), `npm outdated` (only `typescript` `6.0.3` → `7.1.2`, intentionally held below `6.1.0` for `typescript-eslint@8.76.0` peer compatibility), checked all 21 `package.json` dependencies are used, and inspected `package-lock.json` for `hasInstallScript` (`fsevents@2.3.3` macOS optional watcher; `protobufjs@7.6.6` transitive dep of `@google/genai`, whose `postinstall` script was not run under npm 11's `allowScripts` default). `package-lock.json` is committed with `save-exact=true` in `.npmrc`.

## Issues Found & Fixed During Audit

1. **`.gitignore` contradiction:** Line 6 read `.env.example` instead of `!.env.example`, contradicting its comment (`keep .env.example committed`). Restored `!.env.example`.
2. **Vercel ESM import extensions:** Relative imports in `api/` and `shared/` lacked `.js` extensions required under `"type": "module"` on Vercel Node.js ESM. Updated all relative imports in `api/` and `shared/` to `.js`.
3. **API JSON CSP header:** Added `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` to `API_SECURITY_HEADERS` in `api/_lib/http.ts` (and updated `tests/http.test.ts`).
4. **Unbounded manual answer inputs:** Added `maxLength={MAX_REASON_CHARS}` on the `add-item-answer` and `edit-answer` inputs in `src/components/ResultsWorkbench.tsx`.
5. **Readiness blocker focus while filtered:** Clicking a blocker in `ReadinessPanel` previously did not clear an active status filter or scroll/focus the item card. Added `focusSignal` wiring in `src/App.tsx` and `src/components/ResultsWorkbench.tsx` to reset the filter to `all`, scroll to, and focus the card.
6. **Uncleaned copy-feedback timers:** Added `useRef` + `useEffect` cleanup for `window.setTimeout` in `src/components/BriefAndChecklist.tsx` and `src/components/QuestionsPanel.tsx`.
7. **XSS regression coverage:** Added `tests/xss.test.ts` testing server sanitisation and inert escaped rendering via `react-dom/server` `renderToStaticMarkup`.

## Residual Risks

- **In-memory rate limiting is not shared across serverless instances:** `api/_lib/rateLimit.ts` enforces `10`/minute and `100`/day per IP in process memory only. Cold starts reset counters, and multiple warm instances track independently.
- **Pasted text is sent to a third-party AI provider:** When analysing, pasted text (and optional audience note) is transmitted to Google's Gemini API. BriefReady itself does not store, log, or reuse it — nothing learns from live users, and few-shot examples in `src/server/analysis/examples.ts` are static developer-written samples. Users must not paste passwords, personal data, or confidential secrets.
- **No authentication by design:** Both `/api/health` and `/api/analyze` are publicly reachable (protected only by same-origin check on `Origin`, input limits, and best-effort per-instance rate limiting).
- **Prompt injection defense is defense-in-depth, not absolute:** Delimiters and system instructions reduce risk, and the quote validator drops fabricated quotes, but an LLM can still misclassify real substrings or omit/mislabel catalogue decisions.
- **Client IP spoofing risk:** `extractClientIp` reads the first `x-forwarded-for` entry (or `x-real-ip`), which relies on the hosting platform overwriting client-supplied headers.
- **No `gitleaks` binary installed:** Git history secret scanning used a custom regex script across all 4 commits rather than `gitleaks`.

## NOT VERIFIED

- **Live Vercel deployment & production headers:** `vercel.json` headers were verified locally via `curl.exe -I` against a Node server applying the parsed rules, **not** against a live Vercel deployment.
- **Real Gemini API calls:** Although `.env.local` exists locally, live Gemini responses, latency, `responseSchema` acceptance of `nullable: true`, and real prompt-injection resistance were not executed in this audit (to avoid spending quota or exposing secrets).
- **Automated accessibility audit (axe) & interactive browser walkthrough:** `axe` and `playwright` are not installed locally, and Chrome remote debugging (`DevToolsActivePort`) was unavailable, so automated axe scanning, live CSP console verification in a browser, keyboard focus-ring visuals, light/dark mode visual contrast, `360px` mobile reflow, and clipboard clicks in a real browser are **NOT VERIFIED**.
- **`npm run fixtures` against live AI:** The 8-fixture runner uses mocked AI output injected via `createAnalyzeHandler`.
- **`depcheck` binary:** Not installed (did not add a dependency solely for auditing); dependency usage was checked by searching source/config imports.
