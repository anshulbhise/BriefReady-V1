import { describe, expect, it } from 'vitest';
import { normaliseRequest } from '../api/_lib/normalise';
import { runRulesEngine } from '../api/_lib/rules';

describe('normaliseRequest', () => {
  it('strips disallowed control characters while keeping tabs and newlines', () => {
    const raw = 'Line 1\u0000\u0007\n\tLine 2\u001F\r\nLine 3\u007F';
    expect(normaliseRequest(raw)).toBe('Line 1\n\tLine 2\r\nLine 3');
  });
});

describe('runRulesEngine', () => {
  it('flags vague terms as unclear with exact original offsets even with control characters', () => {
    const original = '\u0000Build a modern website quickly, etc. with something like Stripe ASAP.';
    const items = runRulesEngine(original);
    const unclearQuotes = items.filter((i) => i.label === 'unclear').map((i) => i.quote);

    expect(unclearQuotes).toContain('modern');
    expect(unclearQuotes).toContain('quickly');
    expect(unclearQuotes).toContain('etc.');
    expect(unclearQuotes).toContain('something like');
    expect(unclearQuotes).toContain('ASAP');

    const asapItem = items.find((i) => i.quote === 'ASAP');
    expect(asapItem?.reason).toContain('"ASAP"');

    for (const item of items) {
      expect(item.start).not.toBeNull();
      expect(item.end).not.toBeNull();
      expect(original.slice(item.start ?? 0, item.end ?? 0)).toBe(item.quote);
    }
  });

  it('detects literal page counts, dates, and money amounts as confirmed items', () => {
    const original =
      'Scope: 5 pages and 2 screens. Launch by June 15, 2026 (freeze 2026-06-01, kickoff 05/01/2026). Budget $3,500 or 2000 EUR.';
    const items = runRulesEngine(original);
    const confirmed = items.filter((i) => i.label === 'confirmed');
    const quotes = confirmed.map((i) => i.quote);

    expect(quotes).toContain('5 pages');
    expect(quotes).toContain('2 screens');
    expect(quotes).toContain('June 15, 2026');
    expect(quotes).toContain('2026-06-01');
    expect(quotes).toContain('05/01/2026');
    expect(quotes).toContain('$3,500');
    expect(quotes).toContain('2000 EUR');

    for (const item of confirmed) {
      expect(original.slice(item.start ?? 0, item.end ?? 0)).toBe(item.quote);
    }
  });

  it('never emits confirmed items for purely vague text', () => {
    const items = runRulesEngine('Build a modern, sleek, simple website soon.');
    expect(items.filter((i) => i.label === 'confirmed')).toHaveLength(0);
    expect(items.filter((i) => i.label === 'unclear').length).toBeGreaterThanOrEqual(4);
  });
});
