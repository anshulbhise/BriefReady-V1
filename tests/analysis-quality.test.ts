import { describe, expect, it } from 'vitest';
import { isDecisionApplicable } from '../shared/catalogue';
import { runRulesEngine } from '../api/_lib/rules';
import {
  isLowValueQuote,
  isValidResponsibility,
  mergeOverlappingItems,
  sanitiseQuestion,
  validateAndMergeAnalysis,
} from '../api/_lib/validator';
import { buildBrief } from '../src/lib/brief';
import { generateQuestions } from '../src/lib/questions';
import type { EditableReviewItem } from '../src/lib/types';

function makeEditable(overrides: Partial<EditableReviewItem> & { id: string }): EditableReviewItem {
  return {
    label: 'confirmed',
    category: 'deliverable',
    title: 'Sample item',
    quote: 'sample quote',
    start: 0,
    end: 12,
    reason: 'Explicitly stated.',
    source: 'request',
    decisionId: null,
    edited: false,
    ...overrides,
  };
}

describe('overlap merge and zero-overlap guarantee', () => {
  it('merges overlapping items keeping wider quote, Unclear over Confirmed, and combined reasons', () => {
    const original = "We'd love to launch by June 15, 2026 if possible.";
    const startDate = original.indexOf('June 15, 2026');
    const endDate = startDate + 'June 15, 2026'.length;
    const startPhrase = original.indexOf('launch by June 15, 2026 if possible');
    const endPhrase = startPhrase + 'launch by June 15, 2026 if possible'.length;

    const merged = mergeOverlappingItems(
      [
        {
          id: 'rule-confirmed-1',
          label: 'confirmed',
          category: 'date',
          title: 'Explicit date: June 15, 2026',
          quote: 'June 15, 2026',
          start: startDate,
          end: endDate,
          reason: 'Explicit date stated literally in the request.',
          source: 'request',
          decisionId: null,
        },
        {
          id: 'ai-decision-1',
          label: 'unclear',
          category: 'date',
          title: 'Target launch June 15, 2026 (if possible)',
          quote: 'launch by June 15, 2026 if possible',
          start: startPhrase,
          end: endPhrase,
          reason: 'Hedged with "if possible".',
          source: 'request',
          decisionId: 'deadline',
          question: 'Is June 15, 2026 a fixed launch date or a target?',
        },
      ],
      original,
    );

    expect(merged).toHaveLength(1);
    expect(merged[0]?.label).toBe('unclear');
    expect(merged[0]?.quote).toBe('launch by June 15, 2026 if possible');
    expect(merged[0]?.decisionId).toBe('deadline');
    expect(merged[0]?.reason).toContain('if possible');
    expect(merged[0]?.reason).toContain('Explicit date stated');
    expect(merged[0]?.question).toBe('Is June 15, 2026 a fixed launch date or a target?');
  });
});

describe('hedge handling', () => {
  it('keeps approximate list counts Confirmed with hedge preserved and demotes uncertain hedges to Unclear', () => {
    const original =
      'Around 5 pages (Home, Menu, Catering, About, Contact). Maybe blog later. Launch by June 15, 2026 if possible.';

    const result = validateAndMergeAnalysis({
      original,
      rulesItems: runRulesEngine(original),
      aiAvailable: true,
      aiRaw: {
        projectType: 'website',
        items: [
          {
            label: 'confirmed',
            category: 'deliverable',
            title: 'Around 5 pages: Home, Menu, Catering, About, Contact',
            quote: 'Around 5 pages (Home, Menu, Catering, About, Contact)',
            reason: 'Explicit list of five pages.',
          },
          {
            label: 'confirmed',
            category: 'date',
            title: 'Launch June 15, 2026 (if possible)',
            quote: 'Launch by June 15, 2026 if possible',
            reason: 'States a launch date.',
          },
        ],
        decisions: [
          {
            decisionId: 'pages_screens',
            status: 'settled',
            title: 'Around 5 pages: Home, Menu, Catering, About, Contact',
            quote: 'Around 5 pages (Home, Menu, Catering, About, Contact)',
            reason: 'Lists five named pages.',
          },
        ],
      },
    });

    const pages = result.items.find((i) => i.decisionId === 'pages_screens');
    expect(pages?.label).toBe('confirmed');
    expect(pages?.title).toContain('Around 5 pages');

    const launch = result.items.find((i) => i.quote?.includes('if possible'));
    expect(launch?.label).toBe('unclear');
    expect(launch?.reason.toLowerCase()).toContain('if possible');

    const nonMissing = result.items.filter((i) => i.label !== 'missing');
    for (let i = 0; i < nonMissing.length; i += 1) {
      for (let j = i + 1; j < nonMissing.length; j += 1) {
        const a = nonMissing[i];
        const b = nonMissing[j];
        expect((a?.end ?? 0) <= (b?.start ?? 0) || (b?.end ?? 0) <= (a?.start ?? 0)).toBe(true);
      }
    }
  });
});

describe('rule-hit attachment and duplicate suppression', () => {
  it('attaches rule-engine vague terms into containing AI design item and drops covered literal rules', () => {
    const original = 'We need a modern, clean website. Around 5 pages. Budget is $3,500.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: runRulesEngine(original),
      aiAvailable: true,
      aiRaw: {
        projectType: 'website',
        items: [
          {
            label: 'unclear',
            category: 'design',
            title: 'Website visual style',
            quote: 'modern, clean website',
            reason: 'No visual references supplied.',
            question: 'What visual references represent the modern, clean look you want?',
          },
          {
            label: 'confirmed',
            category: 'budget',
            title: 'Budget of $3,500',
            quote: 'Budget is $3,500',
            reason: 'Explicit budget stated.',
          },
          {
            label: 'confirmed',
            category: 'deliverable',
            title: 'Around 5 pages',
            quote: 'Around 5 pages',
            reason: 'Approximate page count stated.',
          },
        ],
        decisions: [],
      },
    });

    const designItems = result.items.filter((i) => i.category === 'design');
    expect(designItems).toHaveLength(1);
    expect(designItems[0]?.reason.toLowerCase()).toContain('modern');
    expect(designItems[0]?.reason.toLowerCase()).toContain('clean');
    expect(result.items.some((i) => i.id.startsWith('rule-'))).toBe(false);
  });

  it('keeps rule-engine vague items standalone in AI-unavailable fallback', () => {
    const original = 'We need a modern, clean website.';
    const result = validateAndMergeAnalysis({
      original,
      rulesItems: runRulesEngine(original),
      aiAvailable: false,
      aiRaw: null,
      aiFailureCode: 'provider_unavailable',
    });

    expect(result.meta.aiUsed).toBe(false);
    expect(result.items.filter((i) => i.label === 'unclear').map((i) => i.quote)).toEqual([
      'modern',
      'clean',
    ]);
  });
});

describe('low-value quote, reply ASAP, and responsibility rejection', () => {
  it('rejects short, greeting, pronoun/stop-word quotes and bare speaker responsibility items', () => {
    expect(isLowValueQuote('Hi!')).toBe(true);
    expect(isLowValueQuote('Hey!')).toBe(true);
    expect(isLowValueQuote('We need')).toBe(true);
    expect(isLowValueQuote('Let us know')).toBe(true);
    expect(isLowValueQuote('Budget is $3,500')).toBe(false);
    expect(isLowValueQuote('ASAP')).toBe(false);

    expect(
      isValidResponsibility({
        category: 'responsibility',
        label: 'confirmed',
        title: 'Bakery team',
        quote: 'We need',
      }),
    ).toBe(false);
    expect(
      isValidResponsibility({
        category: 'responsibility',
        label: 'confirmed',
        title: 'Client supplies photos',
        quote: 'I will send the photos',
      }),
    ).toBe(true);
    expect(
      isValidResponsibility({
        category: 'responsibility',
        label: 'confirmed',
        title: 'Acme supplies copy',
        quote: 'Acme supplies all copy and SVG illustrations',
      }),
    ).toBe(true);
    expect(
      isValidResponsibility({
        category: 'responsibility',
        label: 'confirmed',
        title: 'Final approval',
        quote: 'Final approval by Maya Patel (Head of Marketing)',
        decisionId: 'decision_maker',
      }),
    ).toBe(true);
    expect(
      isValidResponsibility({
        category: 'responsibility',
        label: 'confirmed',
        title: '30-day bug-fix support',
        quote: '30 days of bug-fix support post-launch',
        decisionId: 'post_launch_support',
      }),
    ).toBe(true);

    const original = 'Hey! We need a website. Let us know ASAP!';
    const ruleHits = runRulesEngine(original);
    expect(ruleHits.some((i) => i.quote?.toLowerCase() === 'asap')).toBe(false);

    const result = validateAndMergeAnalysis({
      original,
      rulesItems: ruleHits,
      aiAvailable: true,
      aiRaw: {
        projectType: 'website',
        items: [
          {
            label: 'confirmed',
            category: 'responsibility',
            title: 'Team',
            quote: 'We need',
            reason: 'Speaker phrase.',
          },
          {
            label: 'unclear',
            category: 'date',
            title: 'Reply urgency',
            quote: 'ASAP',
            reason: 'Response timing.',
          },
          {
            label: 'confirmed',
            category: 'deliverable',
            title: 'Website deliverable',
            quote: 'website',
            reason: 'States the deliverable.',
          },
        ],
        decisions: [],
      },
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.quote).toBe('website');
    expect(result.meta.droppedItems).toBe(2);
  });
});

describe('project-type applicability', () => {
  it('omits irrelevant decisions from Missing items for branding_logo', () => {
    expect(isDecisionApplicable('branding_logo', 'hosting_domain')).toBe(false);
    expect(isDecisionApplicable('branding_logo', 'accounts_access')).toBe(false);
    expect(isDecisionApplicable('branding_logo', 'integrations')).toBe(false);
    expect(isDecisionApplicable('branding_logo', 'platform_tech_constraints')).toBe(false);
    expect(isDecisionApplicable('branding_logo', 'design_direction')).toBe(true);
    expect(isDecisionApplicable('mobile_app', 'hosting_domain')).toBe(false);
    expect(isDecisionApplicable('data_dashboard', 'content_provider')).toBe(false);
    expect(isDecisionApplicable('website', 'hosting_domain')).toBe(true);

    const result = validateAndMergeAnalysis({
      original: 'Design a bold logo with SVG and PNG exports.',
      rulesItems: [],
      aiAvailable: true,
      aiRaw: {
        projectType: 'branding_logo',
        items: [],
        decisions: [
          {
            decisionId: 'hosting_domain',
            status: 'not_stated',
            quote: null,
            reason: 'Should be filtered by static table.',
          },
          {
            decisionId: 'accounts_access',
            status: 'not_applicable',
            quote: null,
            reason: 'Not applicable to logos.',
          },
          {
            decisionId: 'decision_maker',
            status: 'not_stated',
            quote: null,
            reason: 'Approver not named.',
          },
        ],
      },
    });

    expect(result.meta.projectType).toBe('branding_logo');
    const missingIds = result.items.filter((i) => i.label === 'missing').map((i) => i.decisionId);
    expect(missingIds).toEqual(['decision_maker']);
  });
});

describe('question sanitising and fallback', () => {
  it('sanitises AI-written questions, uses them when valid, and falls back to title without quote fragments', () => {
    expect(sanitiseQuestion('<b>Should online ordering take payments?</b>')).toBe(
      'Should online ordering take payments?',
    );
    expect(sanitiseQuestion('No question mark here')).toBeUndefined();
    expect(sanitiseQuestion('Visit https://example.com?')).toBeUndefined();
    expect(sanitiseQuestion('a'.repeat(205) + '?')).toBeUndefined();
    expect(sanitiseQuestion('Could you clarify the exact requirement for "x"?')).toBeUndefined();

    const items: EditableReviewItem[] = [
      makeEditable({
        id: 'u-ai-q',
        label: 'unclear',
        category: 'feature',
        title: 'Online cake ordering',
        quote: 'Customers should be able to order cakes online maybe',
        start: 0,
        end: 50,
        question: 'Should online cake ordering include payment at checkout?',
        decisionId: 'core_features',
      }),
      makeEditable({
        id: 'u-fallback',
        label: 'unclear',
        category: 'feature',
        title: 'VIP checkout perk',
        quote: 'Customers should be able to claim a perk',
        start: 51,
        end: 91,
        decisionId: null,
      }),
    ];

    const questions = generateQuestions(items, 'client');
    const aiQ = questions.find((q) => q.sourceItemId === 'u-ai-q');
    expect(aiQ?.text).toBe('Should online cake ordering include payment at checkout?');
    expect(aiQ?.priority).toBe('blocker');

    const fallbackQ = questions.find((q) => q.sourceItemId === 'u-fallback');
    expect(fallbackQ?.text).toBe('Could you clarify what "VIP checkout perk" should include?');
    expect(fallbackQ?.text).not.toContain('Customers should be');
  });
});

describe('brief Budget group and quote deduplication', () => {
  it('places budget items in a Budget section and skips quotes equal to or contained in the title', () => {
    const brief = buildBrief([
      makeEditable({
        id: 'b1',
        category: 'budget',
        title: 'Budget of $3,500',
        quote: '$3,500',
        start: 0,
        end: 6,
        decisionId: 'budget_payment',
      }),
      makeEditable({
        id: 'd1',
        category: 'deliverable',
        title: 'Around 5 pages: Home, Menu',
        quote: 'Around 5 pages: Home, Menu',
        start: 7,
        end: 33,
      }),
      makeEditable({
        id: 'd2',
        category: 'deliverable',
        title: 'Booking flow',
        quote: 'reserve a slot online',
        start: 34,
        end: 55,
      }),
    ]);

    expect(brief.sections.find((s) => s.id === 'budget')?.entries).toEqual(['Budget of $3,500']);
    expect(brief.sections.find((s) => s.id === 'other')?.entries).toEqual([]);
    expect(brief.sections.find((s) => s.id === 'deliverables')?.entries).toEqual([
      'Around 5 pages: Home, Menu',
      'Booking flow (“reserve a slot online”)',
    ]);
    expect(brief.text).toContain('Budget\n- Budget of $3,500');
  });
});
