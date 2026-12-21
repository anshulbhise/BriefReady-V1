import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResultsWorkbench } from '../src/components/ResultsWorkbench';
import { getSourceTagLabel, type EditableReviewItem } from '../src/lib/types';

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

describe('getSourceTagLabel', () => {
  it('labels request items with a quote as "From request"', () => {
    expect(getSourceTagLabel(makeItem({ id: '1', label: 'confirmed', quote: '5 pages' }))).toBe(
      'From request',
    );
    expect(getSourceTagLabel(makeItem({ id: '2', label: 'unclear', quote: 'modern' }))).toBe(
      'From request',
    );
  });

  it('labels user-typed or edited-into-Confirmed items as "Added by you"', () => {
    expect(
      getSourceTagLabel(
        makeItem({
          id: '3',
          label: 'confirmed',
          source: 'user',
          quote: 'modern',
          edited: true,
          userAnswer: 'Minimal grid layout',
        }),
      ),
    ).toBe('Added by you');
    expect(
      getSourceTagLabel(
        makeItem({
          id: '4',
          label: 'missing',
          source: 'user',
          quote: null,
          start: null,
          end: null,
        }),
      ),
    ).toBe('Added by you');
  });

  it('labels Missing items with no quote as "Not stated"', () => {
    expect(
      getSourceTagLabel(
        makeItem({
          id: '5',
          label: 'missing',
          source: 'request',
          quote: null,
          start: null,
          end: null,
        }),
      ),
    ).toBe('Not stated');
  });

  it('renders all three source tags in ResultsWorkbench markup', () => {
    const items: EditableReviewItem[] = [
      makeItem({
        id: 'a',
        title: 'Pages',
        quote: '5 pages',
        source: 'request',
        label: 'confirmed',
      }),
      makeItem({
        id: 'b',
        title: 'Style',
        quote: 'modern',
        source: 'user',
        label: 'confirmed',
        edited: true,
        userAnswer: 'Clean editorial layout',
      }),
      makeItem({
        id: 'c',
        title: 'Hosting not stated',
        quote: null,
        start: null,
        end: null,
        source: 'request',
        label: 'missing',
      }),
    ];

    const html = renderToStaticMarkup(
      createElement(ResultsWorkbench, {
        originalRequest: '5 pages modern website',
        items,
        meta: { aiUsed: true, aiStatus: 'ok', droppedItems: 0, warnings: [] },
        filter: 'all',
        selectedItemId: null,
        focusSignal: 0,
        onFilterChange: () => undefined,
        onSelectItem: () => undefined,
        onUpdateItem: () => undefined,
        onAddItem: () => undefined,
        onDeleteItem: () => null,
        onRestoreItem: () => undefined,
      }),
    );

    expect(html).toContain('From request');
    expect(html).toContain('Added by you');
    expect(html).toContain('Not stated');
  });
});
