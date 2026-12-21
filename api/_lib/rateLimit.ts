/**
 * Best-effort in-memory per-IP rate limiter.
 *
 * IMPORTANT: Serverless function instances do NOT share memory. Under load or
 * across cold starts, each instance tracks its own counters independently, so
 * this limiter only reduces burst traffic per instance rather than enforcing a
 * strict global quota. See SECURITY.md for details.
 */

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

export interface RateLimitOptions {
  readonly perMinuteLimit?: number;
  readonly perDayLimit?: number;
  readonly maxTrackedKeys?: number;
  readonly now?: () => number;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const DEFAULT_PER_MINUTE = 10;
const DEFAULT_PER_DAY = 100;
const DEFAULT_MAX_KEYS = 1000;

export interface RateLimiter {
  check(key: string): RateLimitResult;
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded !== null) {
    const first = forwarded.split(',')[0]?.trim();
    if (first && first.length <= 64) {
      return first;
    }
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp && realIp.length <= 64) {
    return realIp;
  }

  return 'unknown';
}

export function createRateLimiter(options: RateLimitOptions = {}): RateLimiter {
  const perMinuteLimit = options.perMinuteLimit ?? DEFAULT_PER_MINUTE;
  const perDayLimit = options.perDayLimit ?? DEFAULT_PER_DAY;
  const maxTrackedKeys = options.maxTrackedKeys ?? DEFAULT_MAX_KEYS;
  const now = options.now ?? Date.now;
  const buckets = new Map<string, number[]>();

  function pruneOldTimestamps(timestamps: number[], currentTime: number): number[] {
    const cutoff = currentTime - DAY_MS;
    return timestamps.filter((ts) => ts > cutoff);
  }

  function evictStaleKeys(currentTime: number): void {
    if (buckets.size < maxTrackedKeys) {
      return;
    }

    for (const [entryKey, timestamps] of buckets.entries()) {
      const kept = pruneOldTimestamps(timestamps, currentTime);
      if (kept.length === 0) {
        buckets.delete(entryKey);
      } else {
        buckets.set(entryKey, kept);
      }
    }

    if (buckets.size >= maxTrackedKeys) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }
  }

  return {
    check(key: string): RateLimitResult {
      const currentTime = now();
      const existing = buckets.get(key) ?? [];
      const dayTimestamps = pruneOldTimestamps(existing, currentTime);
      const minuteCutoff = currentTime - MINUTE_MS;
      const minuteTimestamps = dayTimestamps.filter((ts) => ts > minuteCutoff);

      if (minuteTimestamps.length >= perMinuteLimit) {
        const oldestInMinute = minuteTimestamps[0] ?? currentTime;
        const retryMs = Math.max(1000, oldestInMinute + MINUTE_MS - currentTime);
        buckets.set(key, dayTimestamps);
        return { allowed: false, retryAfterSeconds: Math.ceil(retryMs / 1000) };
      }

      if (dayTimestamps.length >= perDayLimit) {
        const oldestInDay = dayTimestamps[0] ?? currentTime;
        const retryMs = Math.max(1000, oldestInDay + DAY_MS - currentTime);
        buckets.set(key, dayTimestamps);
        return { allowed: false, retryAfterSeconds: Math.ceil(retryMs / 1000) };
      }

      if (!buckets.has(key)) {
        evictStaleKeys(currentTime);
      }

      dayTimestamps.push(currentTime);
      buckets.set(key, dayTimestamps);
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}
