import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createAnalyzeHandler } from '../api/analyze';
import { createRateLimiter } from '../api/_lib/rateLimit';
import { ResultsWorkbench } from '../src/components/ResultsWorkbench';
import { buildBrief } from '../src/lib/brief';
import { buildTextSegments } from '../src/lib/highlights';
import { generateQuestions } from '../src/lib/questions';
import type { EditableReviewItem } from '../src/lib/types';

describe('XSS protection across API and React rendering', () => {
  it('sanitises AI fields and renders XSS payloads in request text and AI output as inert escaped text', async () => {
    const xssPayload = '<script>window.__xss=1</script><img src=x onerror="alert(1)">';
    const requestText = `Need a modern site ${xssPayload} with 5 pages.`;

    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter({ perMinuteLimit: 50, perDayLimit: 500 }),
      analyzer: {
        async analyze() {
          return {
            items: [
              {
                label: 'confirmed',
                category: 'deliverable',
                title: `<script>alert('title')</script><b>Site</b> <svg onload=alert(1)>`,
                quote: xssPayload,
                reason: `<img src=x onerror=alert('reason')>Explicitly pasted`,
              },
            ],
            decisions: [],
          };
        },
      },
    });

    const response = await handler(
      new Request('https://briefready.example/api/analyze', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://briefready.example',
        },
        body: JSON.stringify({ request: requestText }),
      }),
    );

    expect(response.status).toBe(200);
    const data = (await response.json()) as {
      items: {
        id: string;
        label: 'confirmed' | 'unclear' | 'missing';
        category:
          | 'deliverable'
          | 'feature'
          | 'constraint'
          | 'date'
          | 'responsibility'
          | 'content'
          | 'design'
          | 'technical'
          | 'budget'
          | 'other';
        title: string;
        quote: string | null;
        start: number | null;
        end: number | null;
        reason: string;
        source: 'request' | 'user';
        decisionId: null;
      }[];
      meta: { aiUsed: boolean; aiStatus: 'ok'; droppedItems: number; warnings: string[] };
    };

    const aiItem = data.items.find((item) => item.id === 'ai-item-1');
    expect(aiItem).toBeDefined();
    expect(aiItem?.title).not.toContain('<');
    expect(aiItem?.title).not.toContain('script');
    expect(aiItem?.title).not.toContain('onload');
    expect(aiItem?.reason).not.toContain('<');
    expect(aiItem?.reason).not.toContain('onerror');

    const editableItems: EditableReviewItem[] = data.items.map((item) => ({
      ...item,
      edited: false,
    }));

    // Segments reconstruct original verbatim without executing or injecting HTML.
    expect(
      buildTextSegments(requestText, editableItems)
        .map((seg) => seg.text)
        .join(''),
    ).toBe(requestText);

    // Brief and questions operate on plain text strings.
    const brief = buildBrief(editableItems);
    const questions = generateQuestions(editableItems, 'client');
    expect(brief.text).toContain('To be confirmed');
    expect(questions.length).toBeGreaterThan(0);

    // React static markup must HTML-escape every angle bracket so no script/img element is created.
    const html = renderToStaticMarkup(
      createElement(ResultsWorkbench, {
        originalRequest: requestText,
        items: editableItems,
        meta: data.meta,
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

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<svg onload=');
    expect(html).toContain('&lt;script&gt;window.__xss=1&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  });
});
