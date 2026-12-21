import { createServer, loadEnv } from 'vite';

const envFromFiles = loadEnv('development', process.cwd(), '');
const apiKey = (process.env['GEMINI_API_KEY'] ?? envFromFiles['GEMINI_API_KEY'] ?? '').trim();
const model = (process.env['GEMINI_MODEL'] ?? envFromFiles['GEMINI_MODEL'] ?? '').trim();

if (!apiKey) {
  console.log(JSON.stringify({ ok: false, code: 'key_missing' }));
  process.exit(1);
}

if (!model) {
  console.log(JSON.stringify({ ok: false, code: 'model_not_found' }));
  process.exit(1);
}

const server = await createServer({
  appType: 'custom',
  logLevel: 'silent',
  server: { middlewareMode: true },
});

try {
  const { classifyAiError, createGeminiAnalyzer } =
    await server.ssrLoadModule('/api/_lib/gemini.ts');
  const analyzer = createGeminiAnalyzer({ apiKey, model });

  try {
    await analyzer.analyze({
      request: 'Build a 2 pages website by 2026-12-31.',
    });
    console.log(JSON.stringify({ ok: true, code: 'ok' }));
  } catch (error) {
    const classified = classifyAiError(error);
    console.log(
      JSON.stringify({
        ok: false,
        code: classified.code,
        ...(classified.httpStatus !== null ? { httpStatus: classified.httpStatus } : {}),
      }),
    );
    process.exitCode = 1;
  }
} finally {
  await server.close();
}
