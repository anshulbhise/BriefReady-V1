import { describe, expect, it } from 'vitest';
import { DECISION_CATALOGUE, DECISION_IDS } from '../shared/catalogue';
import { AnalyzeRequestSchema, MAX_REQUEST_CHARS, ReviewItemSchema } from '../shared/schemas';

describe('DECISION_CATALOGUE', () => {
  it('contains the exact 15 fixed decisions with plain-English names', () => {
    expect(DECISION_CATALOGUE).toHaveLength(15);
    expect(DECISION_IDS).toEqual([
      'pages_screens',
      'core_features',
      'content_provider',
      'design_direction',
      'deadline',
      'budget_payment',
      'definition_of_done',
      'revision_rounds',
      'target_audience',
      'platform_tech_constraints',
      'hosting_domain',
      'accounts_access',
      'integrations',
      'post_launch_support',
      'decision_maker',
    ]);
    for (const def of DECISION_CATALOGUE) {
      expect(def.name.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('ReviewItemSchema', () => {
  it('accepts valid confirmed and unclear items with quote and offsets', () => {
    const confirmed = ReviewItemSchema.safeParse({
      id: 'item-1',
      label: 'confirmed',
      category: 'date',
      title: 'Launch date stated',
      quote: '2026-06-15',
      start: 10,
      end: 20,
      reason: 'Explicit calendar date.',
      source: 'request',
      decisionId: 'deadline',
    });

    expect(confirmed.success).toBe(true);
  });

  it('rejects confirmed or unclear items missing quote or offsets', () => {
    const noQuote = ReviewItemSchema.safeParse({
      id: 'item-1',
      label: 'confirmed',
      category: 'date',
      title: 'Launch date stated',
      quote: null,
      start: 10,
      end: 20,
      reason: 'Explicit date.',
      source: 'request',
      decisionId: null,
    });
    const noOffsets = ReviewItemSchema.safeParse({
      id: 'item-2',
      label: 'unclear',
      category: 'design',
      title: 'Unclear style',
      quote: 'modern',
      start: null,
      end: null,
      reason: 'Subjective term.',
      source: 'request',
      decisionId: null,
    });

    expect(noQuote.success).toBe(false);
    expect(noOffsets.success).toBe(false);
  });

  it('accepts missing item with null quote and offsets, rejects missing item with a quote', () => {
    const validMissing = ReviewItemSchema.safeParse({
      id: 'item-3',
      label: 'missing',
      category: 'budget',
      title: 'Budget not stated',
      quote: null,
      start: null,
      end: null,
      reason: 'Not mentioned.',
      source: 'request',
      decisionId: 'budget_payment',
    });
    const invalidMissing = ReviewItemSchema.safeParse({
      id: 'item-4',
      label: 'missing',
      category: 'budget',
      title: 'Budget not stated',
      quote: '$5,000',
      start: null,
      end: null,
      reason: 'Should fail.',
      source: 'request',
      decisionId: 'budget_payment',
    });

    expect(validMissing.success).toBe(true);
    expect(invalidMissing.success).toBe(false);
  });
});

describe('AnalyzeRequestSchema', () => {
  it('accepts valid request with optional audience', () => {
    const parsed = AnalyzeRequestSchema.safeParse({
      request: 'Need a 5 pages website by 2026-06-01.',
      audience: { who: 'Small business owners', purpose: 'Get quotes' },
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects unknown fields, empty or whitespace text, and oversized values', () => {
    expect(
      AnalyzeRequestSchema.safeParse({
        request: 'Build a site',
        extraField: 'unexpected',
      }).success,
    ).toBe(false);

    expect(
      AnalyzeRequestSchema.safeParse({
        request: 'Build a site',
        audience: { who: 'Owners', unknownKey: 'nope' },
      }).success,
    ).toBe(false);

    expect(AnalyzeRequestSchema.safeParse({ request: '' }).success).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ request: '   \n\t  ' }).success).toBe(false);
    expect(
      AnalyzeRequestSchema.safeParse({ request: 'a'.repeat(MAX_REQUEST_CHARS + 1) }).success,
    ).toBe(false);
    expect(
      AnalyzeRequestSchema.safeParse({
        request: 'Build a site',
        audience: { who: 'a'.repeat(101) },
      }).success,
    ).toBe(false);
    expect(
      AnalyzeRequestSchema.safeParse({
        request: 'Build a site',
        audience: { purpose: 'a'.repeat(301) },
      }).success,
    ).toBe(false);
  });
});
