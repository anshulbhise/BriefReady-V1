import type { ProjectType } from '../../../shared/catalogue.js';

export interface FewShotExample {
  readonly id: string;
  readonly projectType: ProjectType;
  readonly request: string;
  readonly idealOutput: {
    readonly items: readonly string[];
    readonly notStatedDecisions: readonly string[];
    readonly notApplicableDecisions: readonly string[];
  };
  readonly doNotOutput: string;
}

/**
 * Six static, compact, original few-shot examples written solely to guide
 * extraction quality. Never populated from, or updated by, live user input.
 */
export const FEW_SHOT_EXAMPLES: readonly FewShotExample[] = [
  {
    id: 'website',
    projectType: 'website',
    request:
      'Hi! We run Harbor Bike Shop and need a fresh, minimal site — around 4 pages (Home, Bikes, Repairs, Contact). Maybe booking tune-ups online, plus shop photos and stuff. Budget is $4,000, aiming to go live October 10 if possible. Let me know ASAP!',
    idealOutput: {
      items: [
        'confirmed|deliverable|"Around 4 pages (Home, Bikes, Repairs, Contact)"|title="Around 4 pages: Home, Bikes, Repairs, Contact"|decision=pages_screens',
        'confirmed|budget|"Budget is $4,000"|title="Budget of $4,000"|decision=budget_payment',
        'unclear|design|"fresh, minimal site"|title="Visual style direction"|reason="Vague terms: fresh, minimal — no visual references."|question="What should a fresh, minimal look mean here, and can you share two sites you like?"|decision=design_direction',
        'unclear|feature|"Maybe booking tune-ups online"|title="Possible online tune-up booking"|reason="Uses maybe; scope, slots, and payments are open."|question="Should online tune-up booking be in version 1, and will customers pay online?"|decision=core_features',
        'unclear|content|"shop photos and stuff"|title="Shop photos and site content"|reason="Does not specify what else is needed or who supplies it."|question="Besides photos, what content is needed, and who will provide it?"|decision=content_provider',
        'unclear|date|"go live October 10 if possible"|title="Target launch October 10 (if possible)"|reason="Tentative launch date hedged with if possible."|question="Is October 10 a firm launch date, and what year applies?"|decision=deadline',
      ],
      notStatedDecisions: [
        'definition_of_done',
        'revision_rounds',
        'target_audience',
        'platform_tech_constraints',
        'hosting_domain',
        'accounts_access',
        'integrations',
        'post_launch_support',
        'decision_maker',
      ],
      notApplicableDecisions: [],
    },
    doNotOutput:
      'Do NOT emit "We run" or "Hi!", do NOT treat "Harbor Bike Shop" as target_audience, do NOT split "fresh" and "minimal" into two items, do NOT duplicate "October 10" as both Confirmed and Unclear, and do NOT flag "Let me know ASAP" as a delivery deadline.',
  },
  {
    id: 'mobile-app',
    projectType: 'mobile_app',
    request:
      'Need an iOS and Android field-inspection app for technicians. Offline checklists and photo upload required. No backend chosen yet. I will share sample checklists next week.',
    idealOutput: {
      items: [
        'confirmed|technical|"iOS and Android"|title="iOS and Android platforms"|decision=platform_tech_constraints',
        'confirmed|target_audience|"for technicians"|title="Field technicians"|decision=target_audience',
        'confirmed|feature|"Offline checklists and photo upload"|title="Offline checklists and photo upload"|decision=core_features',
        'confirmed|responsibility|"I will share sample checklists"|title="Requester shares sample checklists"|decision=content_provider',
        'unclear|date|"next week"|title="Sample checklist delivery timing"|reason="Relative timing with no calendar date."|question="Which exact date will you share the sample checklists?"|decision=null',
      ],
      notStatedDecisions: [
        'pages_screens',
        'design_direction',
        'deadline',
        'budget_payment',
        'definition_of_done',
        'revision_rounds',
        'accounts_access',
        'integrations',
        'post_launch_support',
        'decision_maker',
      ],
      notApplicableDecisions: ['hosting_domain'],
    },
    doNotOutput:
      'Do NOT merge "who supplies checklists" and "next week" into one Confirmed item. Do NOT mark hosting_domain Missing for mobile_app. Do NOT invent screens or app-store accounts.',
  },
  {
    id: 'branding-logo',
    projectType: 'branding_logo',
    request:
      'Looking for a bold, trustworthy logo for Pine Ridge Roasters. Final files in SVG and PNG. Two revision rounds included; Elena approves final artwork.',
    idealOutput: {
      items: [
        'confirmed|deliverable|"SVG and PNG"|title="SVG and PNG logo exports"|decision=core_features',
        'confirmed|constraint|"Two revision rounds"|title="Two revision rounds"|decision=revision_rounds',
        'confirmed|responsibility|"Elena approves final artwork"|title="Elena approves final artwork"|decision=decision_maker',
        'unclear|design|"bold, trustworthy logo"|title="Logo visual direction"|reason="Vague terms: bold, trustworthy — no colour palette or references."|question="What makes a logo feel bold and trustworthy to you, with two examples?"|decision=design_direction',
      ],
      notStatedDecisions: [
        'content_provider',
        'deadline',
        'budget_payment',
        'definition_of_done',
        'target_audience',
      ],
      notApplicableDecisions: [
        'pages_screens',
        'platform_tech_constraints',
        'hosting_domain',
        'accounts_access',
        'integrations',
        'post_launch_support',
      ],
    },
    doNotOutput:
      'Do NOT emit hosting_domain, accounts_access, integrations, pages_screens, platform_tech_constraints, or post_launch_support for branding_logo. Do NOT treat "Pine Ridge Roasters" as target_audience.',
  },
  {
    id: 'data-dashboard',
    projectType: 'data_dashboard',
    request:
      'Internal dashboard for warehouse supervisors with 3 screens (Daily Throughput, Backlog, Exceptions) reading from our Snowflake warehouse. Export to CSV. Needs to be easy to scan.',
    idealOutput: {
      items: [
        'confirmed|deliverable|"3 screens (Daily Throughput, Backlog, Exceptions)"|title="3 screens: Daily Throughput, Backlog, Exceptions"|decision=pages_screens',
        'confirmed|target_audience|"for warehouse supervisors"|title="Warehouse supervisors"|decision=target_audience',
        'confirmed|technical|"from our Snowflake warehouse"|title="Snowflake data source"|decision=integrations',
        'confirmed|feature|"Export to CSV"|title="CSV export"|decision=core_features',
        'unclear|design|"easy to scan"|title="Dashboard layout style"|reason="Vague term: easy to scan — no layout or chart references."|question="Which metrics must be visible first on the screen without scrolling?"|decision=design_direction',
      ],
      notStatedDecisions: [
        'deadline',
        'budget_payment',
        'definition_of_done',
        'revision_rounds',
        'hosting_domain',
        'accounts_access',
        'post_launch_support',
        'decision_maker',
      ],
      notApplicableDecisions: ['content_provider'],
    },
    doNotOutput:
      'Do NOT create a separate item just for "easy to scan" overlapping the design decision. Do NOT mark content_provider Missing for data_dashboard.',
  },
  {
    id: 'one-liner',
    projectType: 'website',
    request: 'Build a sleek website fast.',
    idealOutput: {
      items: [
        'unclear|design|"sleek website"|title="Sleek website style"|reason="Vague term: sleek — scope, pages, and visual references are open."|question="What should sleek look like here, and how many pages do you need?"|decision=design_direction',
        'unclear|date|"fast"|title="Fast delivery timing"|reason="Vague term: fast — no target date."|question="What launch date do you need, and what must be ready by then?"|decision=deadline',
      ],
      notStatedDecisions: [
        'pages_screens',
        'core_features',
        'content_provider',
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
      ],
      notApplicableDecisions: [],
    },
    doNotOutput:
      'Do NOT mark "Build a sleek website" Confirmed because "sleek" is subjective and no concrete scope is named.',
  },
  {
    id: 'well-specified',
    projectType: 'website',
    request:
      'Build 3 pages (Home, Pricing, Contact) for clinic managers using React on Netlify with domain careops.example. Features: plan calculator and HubSpot form. CareOps provides copy/images; design matches the shared Figma file. Launch 2026-11-15. Budget $6,000 paid 50/50. 2 revision rounds. Done = Lighthouse mobile >= 90 and zero broken links. CareOps grants Netlify/HubSpot access by 2026-10-20. 30-day bug-fix support. Final sign-off by Samira Rao.',
    idealOutput: {
      items: [
        'All 15 applicable decisions are explicitly settled with literal quotes, zero vague terms, zero overlaps, and zero Missing items.',
      ],
      notStatedDecisions: [],
      notApplicableDecisions: [],
    },
    doNotOutput:
      'Do NOT invent extra Unclear items (like extra blog sections or unrequested features) when the request already specifies measurable criteria.',
  },
];

export function formatFewShotExamples(): string {
  return FEW_SHOT_EXAMPLES.map((example) => {
    const lines = [
      `Example (${example.id}, projectType=${example.projectType}):`,
      `Input: ${example.request}`,
      `Ideal items: ${example.idealOutput.items.join(' ; ')}`,
    ];
    if (example.idealOutput.notStatedDecisions.length > 0) {
      lines.push(`Missing (not_stated): ${example.idealOutput.notStatedDecisions.join(', ')}`);
    }
    if (example.idealOutput.notApplicableDecisions.length > 0) {
      lines.push(`Not applicable: ${example.idealOutput.notApplicableDecisions.join(', ')}`);
    }
    lines.push(`Avoid: ${example.doNotOutput}`);
    return lines.join('\n');
  }).join('\n\n');
}
