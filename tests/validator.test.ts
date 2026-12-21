import { describe, expect, it } from 'vitest';
import { findQuoteOffsets } from '../api/_lib/matcher';
import { AI_FALLBACK_WARNING, validateAndMergeAnalysis } from '../api/_lib/validator';

describe('findQuoteOffsets', () => {
  it('finds exact quotes with exact offsets', () => {
    const original = 'We need a 5 pages website for our bakery.';
    const match = findQuoteOffsets(original, '5 pages website');
    expect(match).toEqual({
      quote: '5 pages website',
      start: 10,
      end: 25,
    });
  });

  it('matches quotes case-insensitively with collapsed whitespace', () => {
    const original = 'Build   a\nmodern\tWEBSITE by Friday.';
    const match = findQuoteOffsets(original, 'build a modern website');
    expect(match).not.toBeNull();
    expect(match?.quote).toBe('Build   a\nmodern\tWEBSITE');
    expect(original.slice(match?.start ?? 0, match?.end ?? 0)).toBe(match?.quote);
  });

  it('normalises smart quotes to straight quotes when matching', () => {
    const original = 'Brand name is “Northstar Advisory” and it’s urgent.';
    const match = findQuoteOffsets(original, '"Northstar Advisory" and it\'s urgent');
    expect(match).not.toBeNull();
    expect(match?.quote).toBe('“Northstar Advisory” and it’s urgent');
  });

  it('returns null when the quote is invented', () => {
    const original = 'Build a bakery website.';
    expect(findQuoteOffsets(original, 'mobile loyalty app with rewards')).toBeNull();
  });
});

describe('validateAndMergeAnalysis', () => {
  it('drops invented quotes and counts them in droppedItems', () => {
    const original = 'Build a bakery website with 5 pages.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: [],
      aiAvailable: true,
      aiRaw: {
        items: [
          {
            label: 'confirmed',
            category: 'deliverable',
            title: 'Real item',
            quote: 'bakery website',
            reason: 'Explicitly requested.',
          },
          {
            label: 'confirmed',
            category: 'feature',
            title: 'Hallucinated item',
            quote: 'AI chatbot with voice',
            reason: 'Should be dropped.',
          },
        ],
        decisions: [
          {
            decisionId: 'budget_payment',
            status: 'not_stated',
            quote: null,
            reason: 'Not mentioned.',
          },
          {
            decisionId: 'deadline',
            status: 'settled',
            quote: 'next Tuesday',
            reason: 'Invented deadline quote — should be dropped.',
          },
        ],
      },
    });

    expect(result.meta.aiUsed).toBe(true);
    expect(result.meta.aiStatus).toBe('ok');
    expect(result.meta.droppedItems).toBe(2);
    expect(result.items.some((i) => i.title === 'Real item')).toBe(true);
    expect(result.items.some((i) => i.title === 'Hallucinated item')).toBe(false);
    expect(result.items.some((i) => i.decisionId === 'deadline')).toBe(false);

    const missingBudget = result.items.find((i) => i.decisionId === 'budget_payment');
    expect(missingBudget?.label).toBe('missing');
    expect(missingBudget?.quote).toBeNull();
    expect(missingBudget?.start).toBeNull();
    expect(missingBudget?.end).toBeNull();
  });

  it('rejects missing items injected into aiRaw.items and falls back cleanly', () => {
    const original = 'Build a modern website quickly.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: [
        {
          id: 'rule-unclear-1',
          label: 'unclear',
          category: 'design',
          title: 'Unclear term: "modern"',
          quote: 'modern',
          start: 8,
          end: 14,
          reason: '"modern" is subjective.',
          source: 'request',
          decisionId: null,
        },
      ],
      aiAvailable: true,
      aiRaw: {
        items: [
          {
            label: 'missing',
            category: 'budget',
            title: 'Should be rejected',
            quote: 'modern',
            reason: 'Invalid missing item with quote.',
          },
        ],
        decisions: [],
      },
    });

    expect(result.meta.aiUsed).toBe(false);
    expect(result.meta.aiStatus).toBe('invalid_json');
    expect(result.meta.warnings).toContain(AI_FALLBACK_WARNING);
    expect(result.items.filter((i) => i.label === 'missing')).toHaveLength(0);
    expect(result.items).toHaveLength(1);
  });

  it('strips HTML tags and enforces title/reason length limits', () => {
    const original = 'Build a landing page for Acme.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: [],
      aiAvailable: true,
      aiRaw: {
        items: [
          {
            label: 'confirmed',
            category: 'deliverable',
            title: `<script>alert(1)</script><b>Landing</b> ${'A'.repeat(200)}`,
            quote: 'landing page',
            reason: `<img src=x onerror=alert(1)>Explicit ${'B'.repeat(300)}`,
          },
        ],
        decisions: [],
      },
    });

    expect(result.items).toHaveLength(1);
    const item = result.items[0];
    expect(item?.title).not.toContain('<');
    expect(item?.title).not.toContain('script');
    expect(item?.title.length).toBeLessThanOrEqual(120);
    expect(item?.reason).not.toContain('<');
    expect(item?.reason.length).toBeLessThanOrEqual(240);
  });

  it('deduplicates overlapping items and caps results at 60 items', () => {
    const words = Array.from({ length: 70 }, (_, idx) => `item${idx}`).join(' ');
    const aiItems = Array.from({ length: 70 }, (_, idx) => ({
      label: 'confirmed' as const,
      category: 'feature' as const,
      title: `Feature ${idx}`,
      quote: `item${idx}`,
      reason: 'Explicitly listed.',
    }));
    aiItems.push({
      label: 'confirmed',
      category: 'feature',
      title: 'Duplicate item0',
      quote: 'item0',
      reason: 'Duplicate span should be skipped.',
    });

    const result = validateAndMergeAnalysis({
      original: words,
      rulesItems: [],
      aiAvailable: true,
      aiRaw: { items: aiItems, decisions: [] },
    });

    expect(result.items).toHaveLength(60);
    expect(result.meta.warnings.some((w) => w.includes('60'))).toBe(true);
  });

  it('falls back to rules-only items without guessing Missing decisions when AI is unavailable', () => {
    const result = validateAndMergeAnalysis({
      original: 'Build a modern website.',
      rulesItems: [
        {
          id: 'rule-unclear-1',
          label: 'unclear',
          category: 'design',
          title: 'Unclear term: "modern"',
          quote: 'modern',
          start: 8,
          end: 14,
          reason: '"modern" is subjective.',
          source: 'request',
          decisionId: null,
        },
      ],
      aiAvailable: false,
      aiRaw: null,
    });

    expect(result.meta.aiUsed).toBe(false);
    expect(result.meta.aiStatus).toBe('unknown');
    expect(result.meta.droppedItems).toBe(0);
    expect(result.meta.warnings).toContain(AI_FALLBACK_WARNING);
    expect(result.items.filter((i) => i.label === 'missing')).toHaveLength(0);
  });

  it('strips vague words from Confirmed titles and splits the vague word into an Unclear item', () => {
    const original = 'Build a modern website for a bakery.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: [],
      aiAvailable: true,
      aiRaw: {
        items: [
          {
            label: 'confirmed',
            category: 'deliverable',
            title: 'Modern website for a bakery',
            quote: 'modern website for a bakery',
            reason: 'Explicitly requested website.',
          },
        ],
        decisions: [],
      },
    });

    const confirmed = result.items.find((i) => i.label === 'confirmed');
    const unclear = result.items.find((i) => i.label === 'unclear');
    expect(confirmed?.title).toBe('Website for a bakery');
    expect(unclear?.quote?.toLowerCase()).toBe('modern');
  });

  it('reclassifies a Confirmed item to Unclear if its title is purely a vague word', () => {
    const original = 'Keep it modern.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: [],
      aiAvailable: true,
      aiRaw: {
        items: [
          {
            label: 'confirmed',
            category: 'design',
            title: 'Modern',
            quote: 'modern',
            reason: 'Style word.',
          },
        ],
        decisions: [],
      },
    });

    expect(result.items.filter((i) => i.label === 'confirmed')).toHaveLength(0);
    expect(result.items.some((i) => i.label === 'unclear' && i.quote === 'modern')).toBe(true);
  });

  it('replaces bare catalogue names with plain-English titles on decisions', () => {
    const original = 'Must include an online ordering form for cakes.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: [],
      aiAvailable: true,
      aiRaw: {
        items: [],
        decisions: [
          {
            decisionId: 'core_features',
            status: 'settled',
            title: 'Core features',
            quote: 'online ordering form',
            reason: 'Explicitly requested feature.',
          },
        ],
      },
    });

    const item = result.items.find((i) => i.decisionId === 'core_features');
    expect(item?.label).toBe('confirmed');
    expect(item?.title).toBe('Online ordering form');
    expect(item?.title).not.toBe('Core features');
  });
});
