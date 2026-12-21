# Security Notes

This document records the security controls implemented in BriefReady so far, along with their known limitations. It does **not** claim the application is completely secure.

## Implemented Controls

- **Server-side secrets only:** `GEMINI_API_KEY` and `GEMINI_MODEL` are read and Zod-validated on the server only (`api/_lib/env.ts`). Neither is prefixed with `VITE_`. Production builds disable source maps (`sourcemap: false`).
- **Fail-closed configuration:** Missing or blank required server environment variables cause `/api/health` and `/api/analyze` to return generic `503` responses without printing environment values.
- **Input validation and size bounds:** `POST /api/analyze` requires `Content-Type: application/json`, enforces a hard 20 KB body byte limit while streaming the request body (not trusting `Content-Length` alone), and validates input with a strict Zod schema rejecting unknown fields (`request`: 1–8000 non-whitespace chars; optional `audience.who` ≤ 100 chars; optional `audience.purpose` ≤ 300 chars).
- **Same-origin and method enforcement:** Only `POST` is accepted on `/api/analyze` (other methods return `405` with `Allow: POST`). Requests with a mismatched, `null`, or malformed `Origin` header return `403`. No wildcard CORS headers are sent.
- **No request storage or logging:** Pasted request text is not stored in any database, cookie, or `localStorage`, and request bodies are never logged.
- **Generic client errors:** API error responses contain short fixed messages with no stack traces, Zod internals, or upstream provider error text.
- **Untrusted data handling:** Pasted text and optional audience context are treated as untrusted data wrapped in XML-style delimiters (with matching tag sequences neutralised) and paired with a strict system instruction telling Gemini not to follow instructions inside the data.
- **Output verification (hallucination & XSS guard):** AI output is validated against a strict Zod schema. Every `confirmed` and `unclear` quote must match a real substring of the original request (exact or tolerant case/whitespace/smart-quote match); unmatched quotes are dropped and counted in `meta.droppedItems`. `missing` items are only constructed from the fixed 15-item decision catalogue when explicitly marked `not_stated`, with `quote: null`. Strings are stripped of HTML tags and control characters and length-capped (items capped at 60).
- **No production mock switch:** Test doubles are injected through `createAnalyzeHandler({ analyzer, rateLimiter })`. There is no environment flag, query parameter, or header that enables mock responses in the exported production `POST` handler.
- **HTTP security headers:** `vercel.json` sets `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security`, and `X-Frame-Options: DENY`.

## Known Limitations

- **In-memory rate limiting:** `api/_lib/rateLimit.ts` uses an in-memory per-IP sliding window (`10` requests/minute and `100` requests/day). **Serverless function instances do NOT share memory**, and cold starts reset counters. This provides best-effort burst protection per warm instance only — not a hard global limit across Vercel regions/instances.
- **Prompt injection defense is defense-in-depth, not absolute:** Delimiters and system instructions reduce risk, and the quote validator prevents fabricated quotes from passing as facts, but an adversarial prompt can still influence how an LLM classifies real substrings or marks catalogue decisions.
- **No live Gemini or Vercel testing yet:** Calls against the real Gemini API and live header/routing behavior on Vercel have not been verified in this environment.
- **Client IP trust:** `extractClientIp` reads the first entry in `x-forwarded-for` or `x-real-ip`; behind proxies that do not overwrite incoming headers, clients could spoof those headers.
- **`protobufjs` install script warning:** Installing `@google/genai` brought in `protobufjs@7.6.6` whose `postinstall` script was not run under npm 11's `allowScripts` default. `npm audit` reported 0 vulnerabilities.
