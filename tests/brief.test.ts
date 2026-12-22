import { describe, expect, it } from 'vitest';
import { buildBrief } from '../src/lib/brief';
import type { EditableReviewItem } from '../src/lib/types';

function makeItem(overrides: Partial<EditableReviewItem> & { id: string }): EditableReviewItem {
  return {
    label: 'confirmed',
    category: 'deliverable',
    title: 'Item',
    quote: '5 pages',
    start: 0,
    end: 7,
    reason: 'Stated.',
    source: 'request',
    decisionId: null,
    edited: false,
    ...overrides,
  };
}

describe('buildBrief', () => {
  it('groups confirmed items only and lists unclear/missing items strictly under To be confirmed', () => {
    const items: EditableReviewItem[] = [
      makeItem({ id: 'c1', category: 'deliverable', title: '5-page site', quote: '5 pages' }),
      makeItem({ id: 'c2', category: 'feature', title: 'CSV export', quote: 'CSV export' }),
      makeItem({
        id: 'c3',
        category: 'date',
        title: 'Launch date',
        quote: null,
        start: null,
        end: null,
        source: 'user',
        edited: true,
        userAnswer: '15 August 2026',
      }),
      makeItem({
        id: 'u1',
        label: 'unclear',
        category: 'design',
        title: 'Unclear style: "modern"',
        quote: 'modern',
      }),
      makeItem({
        id: 'm1',
        label: 'missing',
        category: 'budget',
        title: 'Budget and payment terms not stated',
        quote: null,
        start: null,
        end: null,
        decisionId: 'budget_payment',
      }),
      makeItem({
        id: 'm2',
        label: 'missing',
        category: 'feature',
        title: 'Core features not stated',
        quote: null,
        start: null,
        end: null,
        decisionId: 'core_features',
      }),
    ];

    const brief = buildBrief(items);

    expect(brief.sections.map((s) => s.heading)).toEqual([
      'Deliverables',
      'Features',
      'Constraints',
      'Dates',
      'Responsibilities',
      'Content',
      'Budget',
      'Other',
    ]);

    expect(brief.sections.find((s) => s.id === 'deliverables')?.entries).toEqual([
      '5-page site (“5 pages”)',
    ]);
    expect(brief.sections.find((s) => s.id === 'dates')?.entries).toEqual([
      'Launch date: 15 August 2026',
    ]);
    expect(brief.sections.find((s) => s.id === 'constraints')?.entries).toEqual([]);
    expect(brief.toBeConfirmed.map((t) => t.title)).toEqual([
      'Unclear style: "modern"',
      'Budget and payment terms not stated',
      'Core features not stated',
    ]);

    // Check text output keeps unresolved items out of fact sections.
    expect(brief.text).toContain('Constraints\n- To be confirmed');
    expect(brief.text).toContain('To be confirmed\n- Unclear style: "modern" (Unclear)');
    expect(brief.text).toContain('- Budget and payment terms not stated (Missing)');

    // Check deliverables checklist marks confirmed vs TBC cleanly.
    expect(brief.checklist.find((c) => c.sourceItemId === 'c1')?.status).toBe('confirmed');
    expect(brief.checklist.find((c) => c.sourceItemId === 'm2')?.status).toBe('tbc');
    expect(brief.checklist.find((c) => c.sourceItemId === 'm2')?.text).toContain('To be confirmed');
  });
});
