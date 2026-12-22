import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuestionsPanel } from '../src/components/QuestionsPanel';
import {
  formatQuestionsText,
  generateQuestions,
  selectVisibleQuestions,
} from '../src/lib/questions';
import type { EditableReviewItem } from '../src/lib/types';

function makeItem(overrides: Partial<EditableReviewItem> & { id: string }): EditableReviewItem {
  return {
    label: 'missing',
    category: 'other',
    title: 'Decision missing',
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

describe('generateQuestions', () => {
  const sampleItems: EditableReviewItem[] = [
    makeItem({
      id: 'c1',
      label: 'confirmed',
      category: 'deliverable',
      quote: '5 pages',
      start: 0,
      end: 7,
      title: '5 pages',
    }),
    makeItem({
      id: 'u1',
      label: 'unclear',
      category: 'design',
      quote: 'modern',
      start: 8,
      end: 14,
      title: 'Unclear term: "modern"',
    }),
    makeItem({
      id: 'm1',
      label: 'missing',
      category: 'budget',
      decisionId: 'budget_payment',
      title: 'Budget and payment terms not stated',
    }),
    makeItem({
      id: 'm2',
      label: 'missing',
      category: 'responsibility',
      decisionId: 'post_launch_support',
      title: 'Post-launch support not stated',
    }),
  ];

  it('ignores confirmed items and assigns Blocker / Important / Nice to have groups', () => {
    const questions = generateQuestions(sampleItems, 'client');
    expect(questions.some((q) => q.sourceItemId === 'c1')).toBe(false);
    expect(questions.find((q) => q.sourceItemId === 'm1')?.priority).toBe('blocker');
    expect(questions.find((q) => q.sourceItemId === 'u1')?.priority).toBe('important');
    expect(questions.find((q) => q.sourceItemId === 'm2')?.priority).toBe('nice_to_have');
    expect(questions.find((q) => q.sourceItemId === 'u1')?.text).toBe(
      'What does "modern" mean to you? Can you share two examples you like?',
    );
  });

  it('uses specific date, vague adjective, content/timing, and <=3-word fallback templates', () => {
    const items: EditableReviewItem[] = [
      makeItem({
        id: 'date1',
        label: 'unclear',
        category: 'date',
        quote: 'ASAP',
        start: 0,
        end: 4,
        title: 'Launch timing unclear',
      }),
      makeItem({
        id: 'adj1',
        label: 'unclear',
        category: 'design',
        quote: 'modern',
        start: 5,
        end: 11,
        title: 'Unclear term: "modern"',
      }),
      makeItem({
        id: 'cnt1',
        label: 'unclear',
        category: 'content',
        quote: 'when I find them',
        start: 12,
        end: 28,
        title: 'Photo delivery timing',
      }),
      makeItem({
        id: 'fb1',
        label: 'unclear',
        category: 'feature',
        quote: 'something extra special for returning VIP buyers in the checkout flow',
        start: 29,
        end: 98,
        title: 'VIP checkout perk',
      }),
    ];

    const clientQuestions = generateQuestions(items, 'client');
    expect(clientQuestions.find((q) => q.sourceItemId === 'date1')?.text).toBe(
      'What date is the launch or deadline, and what must be ready by then?',
    );
    expect(clientQuestions.find((q) => q.sourceItemId === 'adj1')?.text).toBe(
      'What does "modern" mean to you? Can you share two examples you like?',
    );
    expect(clientQuestions.find((q) => q.sourceItemId === 'cnt1')?.text).toBe(
      'When will the content arrive, and who will write any text?',
    );

    const fallback = clientQuestions.find((q) => q.sourceItemId === 'fb1')?.text ?? '';
    expect(fallback).not.toContain('Could you clarify the exact requirement for');
    expect(fallback).not.toContain('returning VIP buyers');
    const quoted = /"([^"]+)"/.exec(fallback)?.[1] ?? '';
    expect(quoted.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(3);

    const dateItem = items[0];
    const adjItem = items[1];
    const fbItem = items[3];
    expect(dateItem && adjItem && fbItem).toBeTruthy();

    const neutralFallback = fbItem
      ? (generateQuestions([fbItem], null).find((q) => q.sourceItemId === 'fb1')?.text ?? '')
      : '';
    const teammateDate = dateItem
      ? (generateQuestions([dateItem], 'teammate').find((q) => q.sourceItemId === 'date1')?.text ??
        '')
      : '';
    const managerAdj = adjItem
      ? (generateQuestions([adjItem], 'manager').find((q) => q.sourceItemId === 'adj1')?.text ?? '')
      : '';
    expect(neutralFallback).toContain('"VIP checkout perk"');
    expect(neutralFallback).not.toContain('something extra special');
    expect(teammateDate).toContain('deadline');
    expect(managerAdj).toContain('"modern"');
  });

  it('uses distinct wording for client, teammate, manager, and neutral audiences', () => {
    const clientQ = generateQuestions(sampleItems, 'client').find(
      (q) => q.sourceItemId === 'm1',
    )?.text;
    const teammateQ = generateQuestions(sampleItems, 'teammate').find(
      (q) => q.sourceItemId === 'm1',
    )?.text;
    const managerQ = generateQuestions(sampleItems, 'manager').find(
      (q) => q.sourceItemId === 'm1',
    )?.text;
    const neutralQ = generateQuestions(sampleItems, 'developer').find(
      (q) => q.sourceItemId === 'm1',
    )?.text;

    expect(new Set([clientQ, teammateQ, managerQ, neutralQ]).size).toBe(4);
  });

  it('formats questions grouped by priority for clipboard copy', () => {
    const text = formatQuestionsText(generateQuestions(sampleItems, null));
    expect(text).toContain('Blocker\n-');
    expect(text).toContain('Important\n-');
    expect(text).toContain('Nice to have\n-');
  });

  it('caps collapsed questions to at most 3 Blocker and 3 Important and shows toggle + copy count', () => {
    const manyItems: EditableReviewItem[] = [
      makeItem({ id: 'b1', decisionId: 'pages_screens', category: 'deliverable', title: 'B1' }),
      makeItem({ id: 'b2', decisionId: 'core_features', category: 'feature', title: 'B2' }),
      makeItem({ id: 'b3', decisionId: 'deadline', category: 'date', title: 'B3' }),
      makeItem({ id: 'b4', decisionId: 'budget_payment', category: 'budget', title: 'B4' }),
      makeItem({ id: 'b5', decisionId: 'content_provider', category: 'content', title: 'B5' }),
      makeItem({ id: 'i1', decisionId: 'design_direction', category: 'design', title: 'I1' }),
      makeItem({ id: 'i2', decisionId: 'definition_of_done', category: 'constraint', title: 'I2' }),
      makeItem({
        id: 'i3',
        decisionId: 'platform_tech_constraints',
        category: 'technical',
        title: 'I3',
      }),
      makeItem({ id: 'i4', decisionId: 'integrations', category: 'technical', title: 'I4' }),
      makeItem({ id: 'n1', decisionId: 'revision_rounds', category: 'constraint', title: 'N1' }),
    ];

    const all = generateQuestions(manyItems, 'client');
    expect(all).toHaveLength(10);

    const collapsed = selectVisibleQuestions(all, false);
    expect(collapsed).toHaveLength(6);
    expect(collapsed.filter((q) => q.priority === 'blocker')).toHaveLength(3);
    expect(collapsed.filter((q) => q.priority === 'important')).toHaveLength(3);
    expect(collapsed.filter((q) => q.priority === 'nice_to_have')).toHaveLength(0);
    expect(selectVisibleQuestions(all, true)).toHaveLength(10);

    const html = renderToStaticMarkup(
      createElement(QuestionsPanel, {
        questions: all,
        audiencePreset: 'client',
        onUpdateQuestion: () => undefined,
        onMoveQuestion: () => undefined,
      }),
    );

    expect(html).toContain('Copy 6 questions');
    expect(html).toContain('Show all 10 questions');
    expect(html).toContain('Blocker (3 of 5)');
    expect(html).toContain('Important (3 of 4)');
    expect(html).not.toContain('Nice to have (');
  });
});
