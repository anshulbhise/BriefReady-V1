import { ApiError } from '@google/genai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnalyzeHandler, GET, POST } from '../api/analyze';
import { createRateLimiter } from '../api/_lib/rateLimit';
import { AI_FALLBACK_WARNING } from '../api/_lib/validator';
import { AnalyzeResponseSchema } from '../shared/schemas';
import fixtures from './fixtures/requests.json';

const originalKey = process.env['GEMINI_API_KEY'];
const originalModel = process.env['GEMINI_MODEL'];

afterEach(() => {
  if (originalKey === undefined) {
    delete process.env['GEMINI_API_KEY'];
  } else {
    process.env['GEMINI_API_KEY'] = originalKey;
  }
  if (originalModel === undefined) {
    delete process.env['GEMINI_MODEL'];
  } else {
    process.env['GEMINI_MODEL'] = originalModel;
  }
});

function makePostRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://briefready.example/api/analyze', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://briefready.example',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/analyze HTTP rules', () => {
  it('returns 405 for non-POST methods with Allow: POST', () => {
    const res = GET();
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST');
  });

  it('returns 403 on cross-origin requests and omits wildcard CORS', async () => {
    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter(),
      analyzer: {
        async analyze() {
          return { items: [], decisions: [] };
        },
      },
    });

    const res = await handler(
      makePostRequest({ request: 'Build a site.' }, { origin: 'https://evil.example' }),
    );
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('returns 415 when Content-Type is not application/json', async () => {
    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter(),
      analyzer: {
        async analyze() {
          return { items: [], decisions: [] };
        },
      },
    });

    const res = await handler(makePostRequest('Build a site.', { 'content-type': 'text/plain' }));
    expect(res.status).toBe(415);
  });

  it('returns 413 when body exceeds 20 KB', async () => {
    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter(),
      analyzer: {
        async analyze() {
          return { items: [], decisions: [] };
        },
      },
    });

    const oversized = JSON.stringify({ request: 'x'.repeat(21 * 1024) });
    const res = await handler(makePostRequest(oversized));
    expect(res.status).toBe(413);
  });

  it('returns 400 for malformed JSON or unknown fields', async () => {
    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter(),
      analyzer: {
        async analyze() {
          return { items: [], decisions: [] };
        },
      },
    });

    expect((await handler(makePostRequest('{bad'))).status).toBe(400);
    expect(
      (await handler(makePostRequest({ request: 'Build a site.', unexpected: true }))).status,
    ).toBe(400);
  });

  it('returns 429 with Retry-After when rate limit is exceeded', async () => {
    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter({ perMinuteLimit: 1, perDayLimit: 10 }),
      analyzer: {
        async analyze() {
          return { items: [], decisions: [] };
        },
      },
    });

    expect((await handler(makePostRequest({ request: 'Build a site.' }))).status).toBe(200);
    const limited = await handler(makePostRequest({ request: 'Build a site.' }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).not.toBeNull();
  });

  it('fails closed with 503 when default production handler lacks env vars', async () => {
    delete process.env['GEMINI_API_KEY'];
    delete process.env['GEMINI_MODEL'];

    const res = await POST(makePostRequest({ request: 'Build a site.' }));
    const body = (await res.json()) as Record<string, unknown>;
    expect(res.status).toBe(503);
    expect(body).toEqual({ error: 'Service unavailable.' });
  });

  it('falls back to rules-only output with fixed aiStatus code and logs no provider text when Gemini call throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter(),
      analyzer: {
        async analyze() {
          throw new ApiError({ message: 'upstream provider secret error detail', status: 429 });
        },
      },
    });

    try {
      const res = await handler(makePostRequest({ request: 'Build a modern website quickly.' }));
      const raw = (await res.json()) as unknown;
      const parsed = AnalyzeResponseSchema.parse(raw);

      expect(res.status).toBe(200);
      expect(parsed.meta.aiUsed).toBe(false);
      expect(parsed.meta.aiStatus).toBe('quota_or_rate');
      expect(parsed.meta.warnings).toContain(AI_FALLBACK_WARNING);
      expect(JSON.stringify(parsed)).not.toContain('upstream provider secret error detail');
      expect(parsed.items.filter((i) => i.label === 'missing')).toHaveLength(0);
      expect(parsed.items.filter((i) => i.label === 'unclear').length).toBeGreaterThanOrEqual(2);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      const logged = String(errorSpy.mock.calls[0]?.[0] ?? '');
      expect(logged).toContain('quota_or_rate');
      expect(logged).toContain('429');
      expect(logged).toContain('requestId');
      expect(logged).not.toContain('upstream provider secret error detail');
      expect(logged).not.toContain('Build a modern website quickly');
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe('8 messy request fixtures', () => {
  for (const fixture of fixtures) {
    it(`meets expected outcomes for fixture: ${fixture.id}`, async () => {
      const handler = createAnalyzeHandler({
        rateLimiter: createRateLimiter({ perMinuteLimit: 100, perDayLimit: 1000 }),
        analyzer: {
          async analyze() {
            return fixture.mockAiOutput;
          },
        },
      });

      const payload = fixture.audience
        ? { request: fixture.request, audience: fixture.audience }
        : { request: fixture.request };

      const res = await handler(makePostRequest(payload));
      expect(res.status).toBe(200);

      const parsed = AnalyzeResponseSchema.parse(await res.json());
      const confirmed = parsed.items.filter((i) => i.label === 'confirmed').length;
      const unclear = parsed.items.filter((i) => i.label === 'unclear').length;
      const missing = parsed.items.filter((i) => i.label === 'missing').length;

      if (fixture.expected.minConfirmed !== undefined) {
        expect(confirmed).toBeGreaterThanOrEqual(fixture.expected.minConfirmed);
      }
      if (fixture.expected.maxConfirmed !== undefined) {
        expect(confirmed).toBeLessThanOrEqual(fixture.expected.maxConfirmed);
      }
      if (fixture.expected.minUnclear !== undefined) {
        expect(unclear).toBeGreaterThanOrEqual(fixture.expected.minUnclear);
      }
      if (fixture.expected.maxUnclear !== undefined) {
        expect(unclear).toBeLessThanOrEqual(fixture.expected.maxUnclear);
      }
      if (fixture.expected.minMissing !== undefined) {
        expect(missing).toBeGreaterThanOrEqual(fixture.expected.minMissing);
      }
      if (fixture.expected.maxMissing !== undefined) {
        expect(missing).toBeLessThanOrEqual(fixture.expected.maxMissing);
      }
      if (fixture.expected.minDropped !== undefined) {
        expect(parsed.meta.droppedItems).toBeGreaterThanOrEqual(fixture.expected.minDropped);
      }
    });
  }
});
