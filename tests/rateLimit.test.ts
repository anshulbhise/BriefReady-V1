import { describe, expect, it } from 'vitest';
import { createRateLimiter, extractClientIp } from '../api/_lib/rateLimit';

describe('createRateLimiter', () => {
  it('enforces per-minute limit and resets after one minute', () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({
      perMinuteLimit: 2,
      perDayLimit: 100,
      now: () => now,
    });

    expect(limiter.check('1.2.3.4').allowed).toBe(true);
    expect(limiter.check('1.2.3.4').allowed).toBe(true);

    const blocked = limiter.check('1.2.3.4');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Different IP is tracked independently.
    expect(limiter.check('5.6.7.8').allowed).toBe(true);

    now += 61_000;
    expect(limiter.check('1.2.3.4').allowed).toBe(true);
  });

  it('enforces per-day limit across minute windows', () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({
      perMinuteLimit: 10,
      perDayLimit: 3,
      now: () => now,
    });

    expect(limiter.check('1.2.3.4').allowed).toBe(true);
    now += 120_000;
    expect(limiter.check('1.2.3.4').allowed).toBe(true);
    now += 120_000;
    expect(limiter.check('1.2.3.4').allowed).toBe(true);

    const blocked = limiter.check('1.2.3.4');
    expect(blocked.allowed).toBe(false);

    now += 86_400_001;
    expect(limiter.check('1.2.3.4').allowed).toBe(true);
  });
});

describe('extractClientIp', () => {
  it('uses the first x-forwarded-for entry or falls back to x-real-ip / unknown', () => {
    const forwarded = new Request('https://briefready.example/api/analyze', {
      headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
    });
    const realIp = new Request('https://briefready.example/api/analyze', {
      headers: { 'x-real-ip': '198.51.100.7' },
    });
    const none = new Request('https://briefready.example/api/analyze');

    expect(extractClientIp(forwarded)).toBe('203.0.113.10');
    expect(extractClientIp(realIp)).toBe('198.51.100.7');
    expect(extractClientIp(none)).toBe('unknown');
  });
});
