import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const fixturesPath = resolve(process.cwd(), 'tests/fixtures/requests.json');
const fixtures = JSON.parse(readFileSync(fixturesPath, 'utf-8'));

const server = await createServer({
  appType: 'custom',
  logLevel: 'silent',
  server: { middlewareMode: true },
});

try {
  const { createAnalyzeHandler } = await server.ssrLoadModule('/api/analyze.ts');
  const { createRateLimiter } = await server.ssrLoadModule('/api/_lib/rateLimit.ts');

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
  if (failures > 0) {
    console.error(`${failures} fixture(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('All 8 fixtures passed (using mocked AI output).');
  }
} finally {
  await server.close();
}
