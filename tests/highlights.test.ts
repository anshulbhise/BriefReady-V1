import { describe, expect, it } from 'vitest';
import { buildTextSegments } from '../src/lib/highlights';
import type { EditableReviewItem } from '../src/lib/types';

function makeItem(overrides: Partial<EditableReviewItem> & { id: string }): EditableReviewItem {
  return {
    label: 'confirmed',
    category: 'deliverable',
    title: 'Item',
    quote: 'hello',
    start: 0,
    end: 5,
    reason: 'Reason',
    source: 'request',
    decisionId: null,
    edited: false,
    ...overrides,
  };
}

describe('buildTextSegments', () => {
  it('reconstructs the exact original text including overlapping spans', () => {
    const original = 'Build a modern 5 pages bakery website ASAP.';
    const items: EditableReviewItem[] = [
      makeItem({ id: 'a', label: 'confirmed', quote: 'modern 5 pages', start: 8, end: 22 }),
      makeItem({ id: 'b', label: 'unclear', quote: 'modern', start: 8, end: 14 }),
      makeItem({ id: 'c', label: 'unclear', quote: 'ASAP', start: 38, end: 42 }),
      makeItem({ id: 'd', label: 'missing', quote: null, start: null, end: null }),
    ];

    const segments = buildTextSegments(original, items);
    expect(segments.map((s) => s.text).join('')).toBe(original);

    const modernSeg = segments.find((s) => s.text === 'modern');
    expect(modernSeg?.highlightLabel).toBe('unclear');
    expect(modernSeg?.itemIds[0]).toBe('b');

    const pagesSeg = segments.find((s) => s.text === ' 5 pages');
    expect(pagesSeg?.highlightLabel).toBe('confirmed');
    expect(pagesSeg?.itemIds).toEqual(['a']);
  });

  it('ignores invalid or out-of-bounds offsets safely', () => {
    const original = 'Short text';
    const items: EditableReviewItem[] = [
      makeItem({ id: 'bad', label: 'confirmed', start: -1, end: 50, quote: 'Short' }),
    ];
    const segments = buildTextSegments(original, items);
    expect(segments).toHaveLength(1);
    expect(segments[0]?.highlightLabel).toBeNull();
    expect(segments[0]?.text).toBe(original);
  });
});
