import type { ReviewCategory } from '../../shared/catalogue';
import type { BriefSection, ChecklistItem, EditableReviewItem, GeneratedBrief } from './types';

type SectionId = BriefSection['id'];

const SECTION_DEFINITIONS: readonly { readonly id: SectionId; readonly heading: string }[] = [
  { id: 'deliverables', heading: 'Deliverables' },
  { id: 'features', heading: 'Features' },
  { id: 'constraints', heading: 'Constraints' },
  { id: 'dates', heading: 'Dates' },
  { id: 'responsibilities', heading: 'Responsibilities' },
  { id: 'content', heading: 'Content' },
  { id: 'budget', heading: 'Budget' },
  { id: 'other', heading: 'Other' },
];

function categoryToSection(category: ReviewCategory): SectionId {
  switch (category) {
    case 'deliverable':
      return 'deliverables';
    case 'feature':
      return 'features';
    case 'constraint':
      return 'constraints';
    case 'date':
      return 'dates';
    case 'responsibility':
      return 'responsibilities';
    case 'content':
      return 'content';
    case 'budget':
      return 'budget';
    case 'design':
    case 'technical':
    case 'other':
      return 'other';
  }
}

function normaliseForCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/[“”"'‘’`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatConfirmedEntry(item: EditableReviewItem): string {
  const answer = item.userAnswer?.trim();
  if (answer && answer.length > 0) {
    return `${item.title}: ${answer}`;
  }
  const quote = item.quote?.trim();
  if (quote && quote.length > 0) {
    const normTitle = normaliseForCompare(item.title);
    const normQuote = normaliseForCompare(quote);
    if (normQuote.length === 0 || normTitle === normQuote || normTitle.includes(normQuote)) {
      return item.title;
    }
    return `${item.title} (“${quote}”)`;
  }
  return item.title;
}

function isDeliverableOrFeature(item: EditableReviewItem): boolean {
  return (
    item.category === 'deliverable' ||
    item.category === 'feature' ||
    item.decisionId === 'pages_screens' ||
    item.decisionId === 'core_features'
  );
}

/**
 * Builds the editable brief strictly from Confirmed items (including user-added
 * confirmed items). Every Unclear or Missing item is placed only in
 * "To be confirmed" and is never presented as a fact.
 */
export function buildBrief(items: readonly EditableReviewItem[]): GeneratedBrief {
  const confirmed = items.filter((item) => item.label === 'confirmed');
  const unresolved = items.filter((item) => item.label === 'unclear' || item.label === 'missing');

  const buckets = new Map<SectionId, string[]>(SECTION_DEFINITIONS.map((def) => [def.id, []]));

  for (const item of confirmed) {
    const sectionId = categoryToSection(item.category);
    const list = buckets.get(sectionId);
    if (list) {
      list.push(formatConfirmedEntry(item));
    }
  }

  const sections: BriefSection[] = SECTION_DEFINITIONS.map((def) => ({
    id: def.id,
    heading: def.heading,
    entries: buckets.get(def.id) ?? [],
  }));

  const toBeConfirmed = unresolved.map((item) => ({
    id: item.id,
    title: item.title,
    label: item.label === 'unclear' ? ('unclear' as const) : ('missing' as const),
  }));

  const checklist: ChecklistItem[] = items.filter(isDeliverableOrFeature).map((item) => {
    if (item.label === 'confirmed') {
      const answer = item.userAnswer?.trim();
      return {
        id: `chk-${item.id}`,
        text: answer ? `${item.title}: ${answer}` : item.title,
        status: 'confirmed',
        checked: false,
        sourceItemId: item.id,
      };
    }
    return {
      id: `chk-${item.id}`,
      text: `${item.title} — To be confirmed`,
      status: 'tbc',
      checked: false,
      sourceItemId: item.id,
    };
  });

  const lines: string[] = ['PROJECT BRIEF (DRAFT)', ''];

  for (const section of sections) {
    lines.push(section.heading);
    if (section.entries.length === 0) {
      lines.push('- To be confirmed');
    } else {
      for (const entry of section.entries) {
        lines.push(`- ${entry}`);
      }
    }
    lines.push('');
  }

  lines.push('To be confirmed');
  if (toBeConfirmed.length === 0) {
    lines.push('- None listed.');
  } else {
    for (const item of toBeConfirmed) {
      const labelText = item.label === 'unclear' ? 'Unclear' : 'Missing';
      lines.push(`- ${item.title} (${labelText})`);
    }
  }

  return {
    sections,
    toBeConfirmed,
    checklist,
    text: lines.join('\n'),
  };
}
