import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer, loadEnv } from 'vite';

const fixturesPath = resolve(process.cwd(), 'tests/fixtures/requests.json');
const fixtures = JSON.parse(readFileSync(fixturesPath, 'utf-8'));

const LIVE_BAKERY_REQUEST =
  'Hi! I need a modern website for my bakery ASAP. Customers must have an online ordering form. I will send the photos when I find them.';

const envFromFiles = loadEnv('development', process.cwd(), '');
const liveApiKey = (process.env['GEMINI_API_KEY'] ?? envFromFiles['GEMINI_API_KEY'] ?? '').trim();
const liveModel = (process.env['GEMINI_MODEL'] ?? envFromFiles['GEMINI_MODEL'] ?? '').trim();

const server = await createServer({
  appType: 'custom',
  logLevel: 'silent',
  server: { middlewareMode: true },
});

try {
  const { createAnalyzeHandler } = await server.ssrLoadModule('/api/analyze.ts');
  const { createRateLimiter } = await server.ssrLoadModule('/api/_lib/rateLimit.ts');
  const { findVagueTermInText } = await server.ssrLoadModule('/api/_lib/rules.ts');

  console.log('Running 8 fixtures against createAnalyzeHandler (MOCKED Gemini output):');
  console.log('');
  console.log(
    ['ID'.padEnd(20), 'HTTP', 'AI', 'CONF', 'UNCL', 'MISS', 'DROP', 'TIME', 'STATUS'].join(' | '),
  );
  console.log('-'.repeat(84));

  let failures = 0;

  for (const fixture of fixtures) {
    const handler = createAnalyzeHandler({
      rateLimiter: createRateLimiter({ perMinuteLimit: 100, perDayLimit: 1000 }),
      analyzer: {
        async analyze() {
          return fixture.mockAiOutput;
        },
      },
    });

    const payload = fixture.audience
      ? { request: fixture.request, audience: fixture.audience }
      : { request: fixture.request };

    const req = new Request('https://briefready.local/api/analyze', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://briefready.local',
      },
      body: JSON.stringify(payload),
    });

    const started = performance.now();
    const res = await handler(req);
    const elapsedMs = (performance.now() - started).toFixed(1);
    const body = await res.json();

    const confirmed = body.items.filter((i) => i.label === 'confirmed').length;
    const unclear = body.items.filter((i) => i.label === 'unclear').length;
    const missing = body.items.filter((i) => i.label === 'missing').length;
    const dropped = body.meta.droppedItems;

    const checks = [];
    if (res.status !== 200) checks.push(`http=${res.status}`);
    if (fixture.expected.minConfirmed !== undefined && confirmed < fixture.expected.minConfirmed) {
      checks.push(`confirmed<${fixture.expected.minConfirmed}`);
    }
    if (fixture.expected.maxConfirmed !== undefined && confirmed > fixture.expected.maxConfirmed) {
      checks.push(`confirmed>${fixture.expected.maxConfirmed}`);
    }
    if (fixture.expected.minUnclear !== undefined && unclear < fixture.expected.minUnclear) {
      checks.push(`unclear<${fixture.expected.minUnclear}`);
    }
    if (fixture.expected.maxUnclear !== undefined && unclear > fixture.expected.maxUnclear) {
      checks.push(`unclear>${fixture.expected.maxUnclear}`);
    }
    if (fixture.expected.minMissing !== undefined && missing < fixture.expected.minMissing) {
      checks.push(`missing<${fixture.expected.minMissing}`);
    }
    if (fixture.expected.maxMissing !== undefined && missing > fixture.expected.maxMissing) {
      checks.push(`missing>${fixture.expected.maxMissing}`);
    }
    if (fixture.expected.minDropped !== undefined && dropped < fixture.expected.minDropped) {
      checks.push(`dropped<${fixture.expected.minDropped}`);
    }

    const ok = checks.length === 0;
    if (!ok) failures += 1;

    console.log(
      [
        fixture.id.padEnd(20),
        String(res.status).padStart(4),
        String(body.meta.aiUsed).padEnd(5),
        String(confirmed).padStart(4),
        String(unclear).padStart(4),
        String(missing).padStart(4),
        String(dropped).padStart(4),
        `${elapsedMs}ms`.padStart(6),
        ok ? 'PASS' : `FAIL (${checks.join(', ')})`,
      ].join(' | '),
    );
  }

  console.log('');
  console.log('Live AI expectations check — bakery request:');

  if (!liveApiKey || !liveModel) {
    console.log('  SKIPPED (GEMINI_API_KEY or GEMINI_MODEL not set in environment / .env.local)');
  } else {
    const prevKey = process.env['GEMINI_API_KEY'];
    const prevModel = process.env['GEMINI_MODEL'];
    process.env['GEMINI_API_KEY'] = liveApiKey;
    process.env['GEMINI_MODEL'] = liveModel;

    try {
      const liveHandler = createAnalyzeHandler({
        rateLimiter: createRateLimiter({ perMinuteLimit: 10, perDayLimit: 100 }),
      });

      const started = performance.now();
      const liveRes = await liveHandler(
        new Request('https://briefready.local/api/analyze', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://briefready.local',
          },
          body: JSON.stringify({ request: LIVE_BAKERY_REQUEST }),
        }),
      );
      const elapsedMs = (performance.now() - started).toFixed(1);
      const liveBody = await liveRes.json();
      const items = liveBody.items ?? [];

      console.log(
        `  HTTP ${liveRes.status} | aiUsed=${liveBody.meta?.aiUsed} | aiStatus=${liveBody.meta?.aiStatus} | dropped=${liveBody.meta?.droppedItems} | time=${elapsedMs}ms`,
      );

      const hasQuoteWithLabel = (needle, label) =>
        items.some(
          (item) =>
            item.label === label &&
            typeof item.quote === 'string' &&
            item.quote.toLowerCase().includes(needle.toLowerCase()),
        );

      const hasMissingDecision = (decisionId) =>
        items.some((item) => item.label === 'missing' && item.decisionId === decisionId);

      const vagueConfirmedTitles = items
        .filter((item) => item.label === 'confirmed' && findVagueTermInText(item.title) !== null)
        .map((item) => item.title);

      const expectations = [
        {
          name: '"online ordering form" is Confirmed',
          pass: hasQuoteWithLabel('online ordering form', 'confirmed'),
        },
        {
          name: '"modern" is Unclear',
          pass: hasQuoteWithLabel('modern', 'unclear'),
        },
        {
          name: '"ASAP" is Unclear',
          pass: hasQuoteWithLabel('ASAP', 'unclear'),
        },
        {
          name: '"when I find them" is Unclear',
          pass: hasQuoteWithLabel('when I find them', 'unclear'),
        },
        {
          name: 'pages, payment and definition of done are Missing',
          pass:
            hasMissingDecision('pages_screens') &&
            hasMissingDecision('budget_payment') &&
            hasMissingDecision('definition_of_done'),
        },
        {
          name: 'no Confirmed title contains a vague term',
          pass: vagueConfirmedTitles.length === 0,
          detail:
            vagueConfirmedTitles.length > 0
              ? `found: ${vagueConfirmedTitles.join(', ')}`
              : undefined,
        },
      ];

      for (const exp of expectations) {
        const suffix = exp.detail ? ` (${exp.detail})` : '';
        console.log(`  [${exp.pass ? 'PASS' : 'FAIL'}] ${exp.name}${suffix}`);
        if (!exp.pass) {
          failures += 1;
        }
      }
    } finally {
      if (prevKey === undefined) delete process.env['GEMINI_API_KEY'];
      else process.env['GEMINI_API_KEY'] = prevKey;
      if (prevModel === undefined) delete process.env['GEMINI_MODEL'];
      else process.env['GEMINI_MODEL'] = prevModel;
    }
  }

  console.log('');
  if (failures > 0) {
    console.error(`${failures} check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('All fixture checks passed.');
  }
} finally {
  await server.close();
}
