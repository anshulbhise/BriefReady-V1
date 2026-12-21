export type ReviewCategory =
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

export interface DecisionDefinition {
  readonly id: DecisionId;
  readonly name: string;
  readonly category: ReviewCategory;
}

export const DECISION_IDS = [
  'pages_screens',
  'core_features',
  'content_provider',
  'design_direction',
  'deadline',
  'budget_payment',
  'definition_of_done',
  'revision_rounds',
  'target_audience',
  'platform_tech_constraints',
  'hosting_domain',
  'accounts_access',
  'integrations',
  'post_launch_support',
  'decision_maker',
] as const;

export type DecisionId = (typeof DECISION_IDS)[number];

export const DECISION_CATALOGUE: readonly DecisionDefinition[] = [
  { id: 'pages_screens', name: 'Pages or screens', category: 'deliverable' },
  { id: 'core_features', name: 'Core features', category: 'feature' },
  { id: 'content_provider', name: 'Who provides content', category: 'content' },
  { id: 'design_direction', name: 'Design direction', category: 'design' },
  { id: 'deadline', name: 'Deadline or launch date', category: 'date' },
  { id: 'budget_payment', name: 'Budget and payment terms', category: 'budget' },
  { id: 'definition_of_done', name: 'Definition of done', category: 'constraint' },
  { id: 'revision_rounds', name: 'Revision rounds', category: 'constraint' },
  { id: 'target_audience', name: 'Target audience', category: 'other' },
  {
    id: 'platform_tech_constraints',
    name: 'Platform and technical constraints',
    category: 'technical',
  },
  { id: 'hosting_domain', name: 'Hosting and domain', category: 'technical' },
  { id: 'accounts_access', name: 'Accounts and access', category: 'responsibility' },
  { id: 'integrations', name: 'Third-party integrations', category: 'technical' },
  { id: 'post_launch_support', name: 'Post-launch support', category: 'responsibility' },
  { id: 'decision_maker', name: 'Final decision-maker', category: 'responsibility' },
] as const;

export const DECISION_MAP: Readonly<Record<DecisionId, DecisionDefinition>> = Object.freeze(
  Object.fromEntries(DECISION_CATALOGUE.map((item) => [item.id, item])) as Record<
    DecisionId,
    DecisionDefinition
  >,
);
