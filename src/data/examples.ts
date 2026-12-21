export interface ExampleRequest {
  readonly id: string;
  readonly name: string;
  readonly request: string;
  readonly audience?: {
    readonly who?: string;
    readonly purpose?: string;
  };
}

/**
 * Four representative samples copied verbatim from tests/fixtures/requests.json.
 * Kept separate from test fixtures so mock AI outputs are never bundled to the client.
 */
export const EXAMPLE_REQUESTS: readonly ExampleRequest[] = [
  {
    id: 'bakery-website',
    name: 'Bakery website',
    request:
      'Hey! We need a modern, clean website for our neighborhood bakery, Crumb & Co. Around 5 pages (Home, Menu, Catering, About, Contact). Customers should be able to order cakes online maybe, plus photos and stuff. Budget is $3,500 and we’d love to launch by June 15, 2026 if possible. Let us know ASAP!',
    audience: {
      who: 'Local bakery customers',
      purpose: 'Share menu and take custom cake inquiries',
    },
  },
  {
    id: 'mobile-app',
    name: 'Mobile app',
    request:
      'Looking to build a user-friendly iOS and Android habit tracker app with push notifications, streaks, and Google sign-in. Needs to be fast and intuitive, scalable to lots of users. Something like Duolingo but simpler, etc. Budget around £15,000, aiming for 2026-09-01.',
  },
  {
    id: 'one-liner',
    name: 'One-liner request',
    request: 'Build a modern website quickly',
  },
  {
    id: 'well-specified',
    name: 'Well-specified request',
    request:
      'Build a 4 pages marketing site (Home, Pricing, Docs, Contact) for B2B SaaS buyers in React + Tailwind CSS hosted on Vercel with domain docs.acme.io. Features: pricing toggle, interactive FAQ accordion, and HubSpot contact form integration. Acme supplies all copy and SVG illustrations. Design follows our Figma file (link shared after kickoff). Launch deadline: 30 July 2026. Budget: $8,000 paid 50% upfront and 50% on launch. Includes 2 revision rounds. Done means Lighthouse mobile score >= 90 and zero broken links on Chrome and Safari. Acme grants Vercel and HubSpot sandbox access by 10 July 2026. Includes 30 days of bug-fix support post-launch. Final approval by Maya Patel (Head of Marketing).',
  },
];
