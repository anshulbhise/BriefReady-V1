import type { DecisionId, ReviewCategory } from '../../shared/catalogue';
import type { EditableReviewItem, PhaseId, PhaseReadiness } from './types';

interface PhaseRule {
  readonly id: PhaseId;
  readonly name: string;
  readonly decisionIds: readonly DecisionId[];
  readonly categories: readonly ReviewCategory[];
}

export const PHASE_RULES: readonly PhaseRule[] = [
  {
    id: 'discovery',
    name: 'Discovery',
    decisionIds: ['target_audience', 'budget_payment', 'deadline', 'decision_maker'],
    categories: ['budget', 'date', 'other'],
  },
  {
    id: 'content',
    name: 'Content',
    decisionIds: ['content_provider', 'design_direction'],
    categories: ['content', 'design'],
  },
  {
    id: 'build',
    name: 'Build',
    decisionIds: [
      'pages_screens',
      'core_features',
      'platform_tech_constraints',
      'integrations',
      'accounts_access',
    ],
    categories: ['deliverable', 'feature', 'technical'],
  },
  {
    id: 'review',
    name: 'Review',
    decisionIds: ['definition_of_done', 'revision_rounds'],
    categories: ['constraint'],
  },
  {
    id: 'delivery',
    name: 'Delivery',
    decisionIds: ['hosting_domain', 'post_launch_support', 'deadline'],
    categories: ['responsibility', 'date'],
  },
];

function itemMatchesPhase(item: EditableReviewItem, rule: PhaseRule): boolean {
  if (item.decisionId !== null) {
    if (rule.decisionIds.includes(item.decisionId)) {
      return true;
    }
    // Keep deadline attached to both Discovery and Delivery even if mapped via decisionId.
    return false;
  }
  return rule.categories.includes(item.category);
}

/**
 * Computes readiness across the 5 project phases.
 * - Any mapped Unclear or Missing item marks a phase "blocked".
 * - When `aiUsed` is false and a phase has no known blockers, it is marked
 *   "not_assessed" rather than "ready" because missing decisions are unknown.
 */
export function calculateReadiness(
  items: readonly EditableReviewItem[],
  aiUsed = true,
): PhaseReadiness[] {
  return PHASE_RULES.map((rule) => {
    const blockers = items.filter(
      (item) =>
        (item.label === 'unclear' || item.label === 'missing') && itemMatchesPhase(item, rule),
    );
    const status: PhaseReadiness['status'] =
      blockers.length > 0 ? 'blocked' : aiUsed ? 'ready' : 'not_assessed';
    return {
      id: rule.id,
      name: rule.name,
      status,
      blockers,
    };
  });
}
