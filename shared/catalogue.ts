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

export const PROJECT_TYPES = [
  'website',
  'web_app',
  'mobile_app',
  'branding_logo',
  'data_dashboard',
  'automation',
  'other',
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];

export const DECISION_MAP: Readonly<Record<DecisionId, DecisionDefinition>> = Object.freeze(
  Object.fromEntries(DECISION_CATALOGUE.map((item) => [item.id, item])) as Record<
    DecisionId,
    DecisionDefinition
  >,
);

/**
 * Static table defining which catalogue decisions apply to each project type.
 * Decisions omitted for a project type are treated as "not_applicable" and never
 * generate Missing items.
 */
export const DECISION_APPLICABILITY: Readonly<Record<ProjectType, readonly DecisionId[]>> =
  Object.freeze({
    website: [...DECISION_IDS],
    web_app: [...DECISION_IDS],
    mobile_app: DECISION_IDS.filter((id) => id !== 'hosting_domain'),
    branding_logo: [
      'core_features',
      'content_provider',
      'design_direction',
      'deadline',
      'budget_payment',
      'definition_of_done',
      'revision_rounds',
      'target_audience',
      'decision_maker',
    ],
    data_dashboard: DECISION_IDS.filter((id) => id !== 'content_provider'),
    automation: [
      'core_features',
      'deadline',
      'budget_payment',
      'definition_of_done',
      'revision_rounds',
      'platform_tech_constraints',
      'hosting_domain',
      'accounts_access',
      'integrations',
      'post_launch_support',
      'decision_maker',
    ],
    other: [...DECISION_IDS],
  });

const APPLICABILITY_SETS: Readonly<Record<ProjectType, ReadonlySet<DecisionId>>> = Object.freeze({
  website: new Set(DECISION_APPLICABILITY.website),
  web_app: new Set(DECISION_APPLICABILITY.web_app),
  mobile_app: new Set(DECISION_APPLICABILITY.mobile_app),
  branding_logo: new Set(DECISION_APPLICABILITY.branding_logo),
  data_dashboard: new Set(DECISION_APPLICABILITY.data_dashboard),
  automation: new Set(DECISION_APPLICABILITY.automation),
  other: new Set(DECISION_APPLICABILITY.other),
});

export function isDecisionApplicable(projectType: ProjectType, decisionId: DecisionId): boolean {
  return APPLICABILITY_SETS[projectType].has(decisionId);
}
