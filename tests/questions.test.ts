import { describe, expect, it } from 'vitest';
import { formatQuestionsText, generateQuestions } from '../src/lib/questions';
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
    expect(questions.find((q) => q.sourceItemId === 'u1')?.text).toContain(
      'What does “modern” mean to you?',
    );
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
});
