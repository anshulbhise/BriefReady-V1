import { describe, expect, it } from 'vitest';
import { calculateReadiness } from '../src/lib/readiness';
import type { EditableReviewItem } from '../src/lib/types';

function makeItem(overrides: Partial<EditableReviewItem> & { id: string }): EditableReviewItem {
  return {
    label: 'missing',
    category: 'other',
    title: 'Missing item',
    quote: null,
    start: null,
    end: null,
    reason: 'Not stated.',
    source: 'request',
    decisionId: null,
    edited: false,
    ...overrides,
  };
}

describe('calculateReadiness', () => {
  it('returns all 5 phases and blocks phases mapped to unclear or missing items', () => {
    const items: EditableReviewItem[] = [
      makeItem({
        id: '1',
        label: 'missing',
        decisionId: 'budget_payment',
        category: 'budget',
        title: 'Budget missing',
      }),
      makeItem({
        id: '2',
        label: 'unclear',
        decisionId: 'design_direction',
        category: 'design',
        quote: 'modern',
        start: 0,
        end: 6,
        title: 'Design unclear',
      }),
      makeItem({
        id: '3',
        label: 'confirmed',
        decisionId: 'pages_screens',
        category: 'deliverable',
        quote: '5 pages',
        start: 7,
        end: 14,
        title: '5 pages',
      }),
    ];

    const phases = calculateReadiness(items);
    expect(phases.map((p) => p.name)).toEqual([
      'Discovery',
      'Content',
      'Build',
      'Review',
      'Delivery',
    ]);

    const byId = Object.fromEntries(phases.map((p) => [p.id, p]));
    expect(byId['discovery']?.status).toBe('blocked');
    expect(byId['discovery']?.blockers.map((b) => b.id)).toEqual(['1']);
    expect(byId['content']?.status).toBe('blocked');
    expect(byId['build']?.status).toBe('ready');
    expect(byId['review']?.status).toBe('ready');
    expect(byId['delivery']?.status).toBe('ready');
  });

  it('unblocks a phase immediately when the blocker is changed to confirmed', () => {
    const blocked = calculateReadiness([
      makeItem({
        id: '1',
        label: 'missing',
        decisionId: 'deadline',
        category: 'date',
        title: 'Deadline missing',
      }),
    ]);
    expect(blocked.find((p) => p.id === 'discovery')?.status).toBe('blocked');
    expect(blocked.find((p) => p.id === 'delivery')?.status).toBe('blocked');

    const resolved = calculateReadiness([
      makeItem({
        id: '1',
        label: 'confirmed',
        decisionId: 'deadline',
        category: 'date',
        title: 'Deadline set',
        userAnswer: '30 July 2026',
        source: 'user',
        edited: true,
      }),
    ]);
    expect(resolved.find((p) => p.id === 'discovery')?.status).toBe('ready');
    expect(resolved.find((p) => p.id === 'delivery')?.status).toBe('ready');
  });
});
