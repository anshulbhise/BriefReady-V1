import type { DecisionId } from '../../shared/catalogue';
import type { AudiencePreset, EditableReviewItem, QuestionItem, QuestionPriority } from './types';

type ToneSet = 'client' | 'teammate' | 'manager' | 'neutral';

const BLOCKER_DECISIONS: ReadonlySet<DecisionId> = new Set([
  'pages_screens',
  'core_features',
  'deadline',
  'budget_payment',
  'content_provider',
  'decision_maker',
]);

const NICE_TO_HAVE_DECISIONS: ReadonlySet<DecisionId> = new Set([
  'revision_rounds',
  'hosting_domain',
  'post_launch_support',
]);

export function resolveToneSet(preset: AudiencePreset): ToneSet {
  if (preset === 'client' || preset === 'teammate' || preset === 'manager') {
    return preset;
  }
  return 'neutral';
}

export function classifyQuestionPriority(item: EditableReviewItem): QuestionPriority {
  if (item.decisionId !== null) {
    if (BLOCKER_DECISIONS.has(item.decisionId)) {
      return 'blocker';
    }
    if (NICE_TO_HAVE_DECISIONS.has(item.decisionId)) {
      return 'nice_to_have';
    }
    return 'important';
  }

  if (item.category === 'deliverable' || item.category === 'date' || item.category === 'budget') {
    return 'blocker';
  }
  if (item.category === 'other') {
    return 'nice_to_have';
  }
  return 'important';
}

interface MissingTemplates {
  readonly [key: string]: Record<ToneSet, string>;
}

const MISSING_DECISION_TEMPLATES: MissingTemplates = {
  pages_screens: {
    client: 'Which exact pages or screens do you need included in this first version?',
    teammate: 'Can you share the exact list of pages or screens we are building?',
    manager: 'Which pages or screens are in scope for approval and launch?',
    neutral: 'Which specific pages or screens should be included?',
  },
  core_features: {
    client: 'What are the must-have features for launch, and what can wait for later?',
    teammate: 'Which core features are required for v1 versus deferred?',
    manager: 'Which core features must be delivered to meet this milestone?',
    neutral: 'Which core features are required versus out of scope?',
  },
  content_provider: {
    client:
      'Who will supply the final text, images, and brand assets, and when will they be ready?',
    teammate: 'Who owns final copy and media assets, and when do we get them?',
    manager: 'Which team or owner is providing final copy and media assets?',
    neutral: 'Who will provide final copy, images, and other content, and by when?',
  },
  design_direction: {
    client: 'Do you have brand guidelines or two example sites/apps whose look you like?',
    teammate: 'Are there existing design tokens, Figma files, or references we should follow?',
    manager: 'Which visual guidelines or reference designs are approved for this project?',
    neutral: 'What design guidelines or concrete visual references should be followed?',
  },
  deadline: {
    client: 'What target launch date are you aiming for, and is that date fixed or flexible?',
    teammate: 'What deadline are we working toward, and are there hard dependencies?',
    manager: 'What is the target delivery date and any hard external deadline?',
    neutral: 'What is the target deadline or launch date, and is it fixed?',
  },
  budget_payment: {
    client: 'What budget range have you set aside, and what payment schedule works for you?',
    teammate: 'Is there a budget cap or effort limit we need to scope around?',
    manager: 'What budget ceiling and milestone approval process apply here?',
    neutral: 'What budget and payment terms apply to this work?',
  },
  definition_of_done: {
    client: 'How will we both know the project is complete and ready to launch?',
    teammate: 'What acceptance criteria or checks define done before we ship?',
    manager: 'What sign-off criteria must pass before this is considered complete?',
    neutral: 'What measurable criteria define completion?',
  },
  revision_rounds: {
    client: 'How many rounds of feedback and revisions would you like included?',
    teammate: 'How many review iterations are planned before code freeze?',
    manager: 'How many revision rounds should we schedule before final sign-off?',
    neutral: 'How many revision rounds are included?',
  },
  target_audience: {
    client: 'Who are the primary users or customers you want this built for?',
    teammate: 'Which user group should we optimise the flows and wording for?',
    manager: 'Which target audience or segment is the priority for this release?',
    neutral: 'Who is the primary target audience?',
  },
  platform_tech_constraints: {
    client: 'Do you have any required platforms, CMS tools, or technical preferences?',
    teammate: 'What stack, browser support, or technical constraints apply?',
    manager: 'Are there mandated platforms, security requirements, or tech constraints?',
    neutral: 'Which platforms, browsers, or technical constraints apply?',
  },
  hosting_domain: {
    client: 'Do you already have a domain name and hosting provider, or should we plan for that?',
    teammate: 'Where will this be hosted, and who manages DNS and environments?',
    manager: 'Which hosting environment and domain ownership should be used?',
    neutral: 'Which hosting provider and domain will be used, and who owns them?',
  },
  accounts_access: {
    client: 'Which accounts or logins will you share access to, and who owns them?',
    teammate: 'Which repos, environments, or service credentials do we need access to?',
    manager: 'Who will grant access to the required accounts and environments?',
    neutral: 'Which accounts and access permissions are needed, and who provides them?',
  },
  integrations: {
    client: 'Should this connect to any third-party tools (payments, CRM, email, analytics)?',
    teammate: 'Which external APIs or third-party integrations are in scope?',
    manager: 'Which external systems or tools must integrate with this release?',
    neutral: 'Are any third-party integrations required?',
  },
  post_launch_support: {
    client: 'What level of support or maintenance do you need after launch?',
    teammate: 'Who handles bug fixes, monitoring, and updates after launch?',
    manager: 'What post-launch support window and ownership model are expected?',
    neutral: 'What post-launch support or maintenance is expected?',
  },
  decision_maker: {
    client: 'Who will give final approval on designs, scope changes, and launch?',
    teammate: 'Who has final call on open product or scope trade-offs?',
    manager: 'Who is the single final approver for scope and launch sign-off?',
    neutral: 'Who is the final decision-maker for approvals and scope changes?',
  },
};

function buildUnclearQuestion(item: EditableReviewItem, tone: ToneSet): string {
  const quote = item.quote?.trim();
  const subject = quote ? `“${quote}”` : item.title;

  if (
    quote &&
    /^(modern|clean|sleek|minimal|minimalist|professional|beautiful|engaging|creative|polished|nice[- ]looking)$/i.test(
      quote,
    )
  ) {
    switch (tone) {
      case 'client':
        return `What does ${subject} mean to you? Can you share two examples you like?`;
      case 'teammate':
        return `What concrete style do you mean by ${subject}? Any reference we should match?`;
      case 'manager':
        return `How should we define ${subject} for review? Are there approved examples to follow?`;
      case 'neutral':
        return `What does ${subject} mean in concrete terms? Can you share two references?`;
    }
  }

  if (quote && /^(fast|quickly|asap|soon|later)$/i.test(quote)) {
    switch (tone) {
      case 'client':
        return `You mentioned ${subject} — what specific date or performance target do you need?`;
      case 'teammate':
        return `What concrete date or latency target replaces ${subject}?`;
      case 'manager':
        return `Can we turn ${subject} into a specific target date or measurable goal?`;
      case 'neutral':
        return `What specific date or measurable target is meant by ${subject}?`;
    }
  }

  switch (tone) {
    case 'client':
      return `Could you clarify what you have in mind for ${subject}?`;
    case 'teammate':
      return `Can we pin down exact scope for ${subject}?`;
    case 'manager':
      return `What specific requirement should we commit to for ${subject}?`;
    case 'neutral':
      return `Could you clarify the exact requirement for ${subject}?`;
  }
}

function buildFallbackMissingQuestion(item: EditableReviewItem, tone: ToneSet): string {
  const topic = item.title.replace(/\s+not stated$/i, '').trim();
  switch (tone) {
    case 'client':
      return `Could you share your preference for ${topic.toLowerCase()}?`;
    case 'teammate':
      return `What should we assume or confirm for ${topic.toLowerCase()}?`;
    case 'manager':
      return `What decision applies to ${topic.toLowerCase()}?`;
    case 'neutral':
      return `What is the requirement for ${topic.toLowerCase()}?`;
  }
}

/**
 * Deterministically generates prioritised clarification questions from Missing
 * and Unclear items using audience-specific phrasing templates.
 */
export function generateQuestions(
  items: readonly EditableReviewItem[],
  audiencePreset: AudiencePreset,
): QuestionItem[] {
  const tone = resolveToneSet(audiencePreset);
  const questions: QuestionItem[] = [];
  const seenTexts = new Set<string>();

  for (const item of items) {
    if (item.label === 'confirmed') {
      continue;
    }

    let text: string;
    if (item.label === 'missing' && item.decisionId !== null) {
      const templateSet = MISSING_DECISION_TEMPLATES[item.decisionId];
      text = templateSet?.[tone] ?? buildFallbackMissingQuestion(item, tone);
    } else if (item.label === 'unclear') {
      text = buildUnclearQuestion(item, tone);
    } else {
      text = buildFallbackMissingQuestion(item, tone);
    }

    const dedupeKey = text.toLowerCase();
    if (seenTexts.has(dedupeKey)) {
      continue;
    }
    seenTexts.add(dedupeKey);

    questions.push({
      id: `q-${item.id}`,
      priority: classifyQuestionPriority(item),
      text,
      sourceItemId: item.id,
      decisionId: item.decisionId,
      edited: false,
    });
  }

  return questions;
}

const PRIORITY_HEADINGS: readonly {
  readonly priority: QuestionPriority;
  readonly label: string;
}[] = [
  { priority: 'blocker', label: 'Blocker' },
  { priority: 'important', label: 'Important' },
  { priority: 'nice_to_have', label: 'Nice to have' },
];

const DEFAULT_BLOCKER_LIMIT = 3;
const DEFAULT_IMPORTANT_LIMIT = 3;

export function selectVisibleQuestions(
  questions: readonly QuestionItem[],
  expanded: boolean,
): QuestionItem[] {
  if (expanded) {
    return [...questions];
  }

  const blockers = questions
    .filter((q) => q.priority === 'blocker')
    .slice(0, DEFAULT_BLOCKER_LIMIT);
  const important = questions
    .filter((q) => q.priority === 'important')
    .slice(0, DEFAULT_IMPORTANT_LIMIT);

  return [...blockers, ...important];
}

export function formatQuestionsText(questions: readonly QuestionItem[]): string {
  const lines: string[] = [];

  for (const group of PRIORITY_HEADINGS) {
    const groupItems = questions.filter((q) => q.priority === group.priority);
    if (groupItems.length === 0) {
      continue;
    }
    lines.push(group.label);
    for (const q of groupItems) {
      lines.push(`- ${q.text}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
