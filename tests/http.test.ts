import { afterEach, describe, expect, it } from 'vitest';
import { isSameOriginRequest, jsonResponse } from '../api/_lib/http';
import { GET } from '../api/health';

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

describe('isSameOriginRequest', () => {
  it('allows requests with no Origin header', () => {
    const request = new Request('https://briefready.example/api/health');
    expect(isSameOriginRequest(request)).toBe(true);
  });

  it('allows requests whose Origin matches request URL origin', () => {
    const request = new Request('https://briefready.example/api/health', {
      headers: { Origin: 'https://briefready.example' },
    });
    expect(isSameOriginRequest(request)).toBe(true);
  });

  it('rejects cross-origin requests', () => {
    const request = new Request('https://briefready.example/api/health', {
      headers: { Origin: 'https://other.example' },
    });
    expect(isSameOriginRequest(request)).toBe(false);
  });

  it('rejects null or malformed Origin headers', () => {
    const nullOrigin = new Request('https://briefready.example/api/health', {
      headers: { Origin: 'null' },
    });
    const badOrigin = new Request('https://briefready.example/api/health', {
      headers: { Origin: 'not-a-url' },
    });

    expect(isSameOriginRequest(nullOrigin)).toBe(false);
    expect(isSameOriginRequest(badOrigin)).toBe(false);
  });
});

describe('jsonResponse', () => {
  it('applies security headers and omits wildcard CORS', () => {
    const response = jsonResponse({ status: 'ok' }, 200);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-security-policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('GET /api/health', () => {
  it('fails closed with 503 and a generic error when env vars are missing', async () => {
    delete process.env['GEMINI_API_KEY'];
    delete process.env['GEMINI_MODEL'];

    const response = GET(new Request('https://briefready.example/api/health'));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(503);
    expect(body).toEqual({ error: 'Service unavailable.' });
  });

  it('returns 200 ok when env vars are valid', async () => {
    process.env['GEMINI_API_KEY'] = 'configured-key';
    process.env['GEMINI_MODEL'] = 'configured-model';

    const response = GET(new Request('https://briefready.example/api/health'));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: 'ok' });
  });

  it('rejects cross-origin requests with 403', async () => {
    process.env['GEMINI_API_KEY'] = 'configured-key';
    process.env['GEMINI_MODEL'] = 'configured-model';

    const response = GET(
      new Request('https://briefready.example/api/health', {
        headers: { Origin: 'https://attacker.example' },
      }),
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: 'Forbidden.' });
  });
});
