import type { DecisionId, ReviewCategory } from '../../shared/catalogue';
import type { ReviewItem } from '../../shared/schemas';

export type AudiencePreset = 'client' | 'teammate' | 'manager' | 'developer' | 'other' | null;

export interface EditableReviewItem extends ReviewItem {
  readonly edited: boolean;
  readonly userAnswer?: string;
}

export type PhaseId = 'discovery' | 'content' | 'build' | 'review' | 'delivery';

export interface PhaseReadiness {
  readonly id: PhaseId;
  readonly name: string;
  readonly status: 'ready' | 'blocked' | 'not_assessed';
  readonly blockers: readonly EditableReviewItem[];
}

export type QuestionPriority = 'blocker' | 'important' | 'nice_to_have';

export interface QuestionItem {
  readonly id: string;
  readonly priority: QuestionPriority;
  readonly text: string;
  readonly sourceItemId: string;
  readonly decisionId: DecisionId | null;
  readonly edited: boolean;
}

export interface ChecklistItem {
  readonly id: string;
  readonly text: string;
  readonly status: 'confirmed' | 'tbc';
  readonly checked: boolean;
  readonly sourceItemId: string;
}

export interface BriefSection {
  readonly id:
    | 'deliverables'
    | 'features'
    | 'constraints'
    | 'dates'
    | 'responsibilities'
    | 'content'
    | 'budget'
    | 'other';
  readonly heading: string;
  readonly entries: readonly string[];
}

export interface GeneratedBrief {
  readonly sections: readonly BriefSection[];
  readonly toBeConfirmed: readonly {
    readonly id: string;
    readonly title: string;
    readonly label: 'unclear' | 'missing';
  }[];
  readonly checklist: readonly ChecklistItem[];
  readonly text: string;
}

export const CATEGORY_LABELS: Readonly<Record<ReviewCategory, string>> = {
  deliverable: 'Deliverable',
  feature: 'Feature',
  constraint: 'Constraint',
  date: 'Date',
  responsibility: 'Responsibility',
  content: 'Content',
  design: 'Design',
  technical: 'Technical',
  budget: 'Budget',
  other: 'Other',
};

export const STATUS_LABELS: Readonly<Record<ReviewItem['label'], string>> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
};

export type SourceTagLabel = 'From request' | 'Added by you' | 'Not stated';

export function getSourceTagLabel(
  item: Pick<EditableReviewItem, 'label' | 'source' | 'quote'>,
): SourceTagLabel {
  if (item.source === 'user') {
    return 'Added by you';
  }
  if (item.label === 'missing' || item.quote === null || item.quote.trim().length === 0) {
    return 'Not stated';
  }
  return 'From request';
}
