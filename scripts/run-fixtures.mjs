import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer, loadEnv } from 'vite';

const fixturesPath = resolve(process.cwd(), 'tests/fixtures/requests.json');
const fixtures = JSON.parse(readFileSync(fixturesPath, 'utf-8'));

const LIVE_CRUMB_REQUEST =
  "Hey! We need a modern, clean website for our neighborhood bakery, Crumb & Co. Around 5 pages (Home, Menu, Catering, About, Contact). Customers should be able to order cakes online maybe, plus photos and stuff. Budget is $3,500 and we'd love to launch by June 15, 2026 if possible. Let us know ASAP!";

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

  console.log(
    `Running ${fixtures.length} fixtures against createAnalyzeHandler (MOCKED Gemini output):`,
  );
  console.log('');
  console.log(
    [
      'ID'.padEnd(20),
      'TYPE'.padEnd(14),
      'HTTP',
      'CONF',
      'UNCL',
      'MISS',
      'DROP',
      'OVLP',
      'TIME',
      'STATUS',
    ].join(' | '),
  );
  console.log('-'.repeat(104));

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
    const nonMissing = body.items.filter((i) => i.label !== 'missing');
    let overlaps = 0;
    for (let i = 0; i < nonMissing.length; i += 1) {
      for (let j = i + 1; j < nonMissing.length; j += 1) {
        const a = nonMissing[i];
        const b = nonMissing[j];
        if (a.start < b.end && b.start < a.end) overlaps += 1;
      }
    }

    const checks = [];
    if (res.status !== 200) checks.push(`http=${res.status}`);
    if (overlaps > 0) checks.push(`overlaps=${overlaps}`);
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
        String(body.meta.projectType ?? '-').padEnd(14),
        String(res.status).padStart(4),
        String(confirmed).padStart(4),
        String(unclear).padStart(4),
        String(missing).padStart(4),
        String(dropped).padStart(4),
        String(overlaps).padStart(4),
        `${elapsedMs}ms`.padStart(6),
        ok ? 'PASS' : `FAIL (${checks.join(', ')})`,
      ].join(' | '),
    );
  }

  console.log('');
  console.log('Live AI regression check — Crumb & Co. bakery request:');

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
          body: JSON.stringify({ request: LIVE_CRUMB_REQUEST }),
        }),
      );
      const elapsedMs = (performance.now() - started).toFixed(1);
      const liveBody = await liveRes.json();
      const items = liveBody.items ?? [];

      console.log(
        `  HTTP ${liveRes.status} | projectType=${liveBody.meta?.projectType ?? '-'} | aiUsed=${liveBody.meta?.aiUsed} | aiStatus=${liveBody.meta?.aiStatus} | dropped=${liveBody.meta?.droppedItems} | items=${items.length} | time=${elapsedMs}ms`,
      );

      if (!liveBody.meta?.aiUsed) {
        console.log('  SKIPPED assertions (live AI unavailable right now)');
      } else {
        const nonMissing = items.filter((item) => item.label !== 'missing');
        let overlaps = 0;
        for (let i = 0; i < nonMissing.length; i += 1) {
          for (let j = i + 1; j < nonMissing.length; j += 1) {
            if (
              nonMissing[i].start < nonMissing[j].end &&
              nonMissing[j].start < nonMissing[i].end
            ) {
              overlaps += 1;
            }
          }
        }
        const quoteLowerSet = new Set(nonMissing.map((i) => (i.quote ?? '').toLowerCase()));
        const hasMissing = (decisionId) =>
          items.some((item) => item.label === 'missing' && item.decisionId === decisionId);
        const vagueConfirmedTitles = items
          .filter((item) => item.label === 'confirmed' && findVagueTermInText(item.title) !== null)
          .map((item) => item.title);

        const expectations = [
          {
            name: 'projectType is website',
            pass: liveBody.meta?.projectType === 'website',
          },
          {
            name: 'zero overlapping non-Missing items',
            pass: overlaps === 0,
            detail: overlaps > 0 ? `overlaps=${overlaps}` : undefined,
          },
          {
            name: 'pages Confirmed with "Around 5" hedge kept in title',
            pass: items.some(
              (i) =>
                i.label === 'confirmed' &&
                i.decisionId === 'pages_screens' &&
                /around\s+5/i.test(i.title),
            ),
          },
          {
            name: 'budget $3,500 is Confirmed',
            pass: items.some(
              (i) =>
                i.label === 'confirmed' &&
                i.category === 'budget' &&
                (i.quote ?? '').includes('$3,500'),
            ),
          },
          {
            name: 'single Unclear design item covering modern & clean',
            pass:
              items.filter((i) => i.category === 'design' && i.label === 'unclear').length === 1,
          },
          {
            name: 'online cake ordering ("maybe") is Unclear',
            pass: items.some(
              (i) => i.label === 'unclear' && (i.quote ?? '').toLowerCase().includes('order cakes'),
            ),
          },
          {
            name: 'launch date ("if possible") is Unclear',
            pass: items.some(
              (i) =>
                i.label === 'unclear' && (i.quote ?? '').toLowerCase().includes('june 15, 2026'),
            ),
          },
          {
            name: 'no noise items ("We need", "Hey!", "ASAP", bakery name as audience)',
            pass:
              !quoteLowerSet.has('we need') &&
              !quoteLowerSet.has('hey!') &&
              !items.some(
                (i) => i.label !== 'missing' && (i.quote ?? '').trim().toLowerCase() === 'asap',
              ) &&
              !items.some((i) => i.decisionId === 'target_audience' && i.label !== 'missing'),
          },
          {
            name: 'applicable Missing items include target_audience, definition_of_done, revision_rounds, decision_maker, hosting_domain, post_launch_support',
            pass:
              hasMissing('target_audience') &&
              hasMissing('definition_of_done') &&
              hasMissing('revision_rounds') &&
              hasMissing('decision_maker') &&
              hasMissing('hosting_domain') &&
              hasMissing('post_launch_support'),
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
