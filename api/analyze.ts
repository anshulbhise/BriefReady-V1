import { randomUUID } from 'node:crypto';
import { AnalyzeRequestSchema, MAX_BODY_BYTES, type AiFailureCode } from '../shared/schemas.js';
import { getServerEnv, ServerConfigError } from './_lib/env.js';
import { classifyAiError, createGeminiAnalyzer, type AiAnalyzer } from './_lib/gemini.js';
import { isSameOriginRequest, jsonResponse } from './_lib/http.js';
import { normaliseRequest } from './_lib/normalise.js';
import { createRateLimiter, extractClientIp, type RateLimiter } from './_lib/rateLimit.js';
import { runRulesEngine } from './_lib/rules.js';
import { validateAndMergeAnalysis } from './_lib/validator.js';

const defaultRateLimiter = createRateLimiter({ perMinuteLimit: 10, perDayLimit: 100 });

export interface AnalyzeHandlerDependencies {
  readonly analyzer?: AiAnalyzer;
  readonly rateLimiter?: RateLimiter;
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('Payload too large.');
    this.name = 'PayloadTooLargeError';
  }
}

function isJsonContentType(headerValue: string | null): boolean {
  if (headerValue === null) {
    return false;
  }
  const mediaType = headerValue.split(';')[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
}

async function readBodyWithLimit(request: Request, maxBytes: number): Promise<string> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }

  if (request.body === null) {
    return '';
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

function methodNotAllowed(): Response {
  return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
}

/**
 * Factory for dependency injection in tests and fixture scripts.
 * The exported POST handler always uses the real Gemini client; there is no
 * environment flag, query parameter, or header switch to enable mocks in production.
 */
export function createAnalyzeHandler(deps: AnalyzeHandlerDependencies = {}) {
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;

  return async function handleAnalyze(request: Request): Promise<Response> {
    if (request.method.toUpperCase() !== 'POST') {
      return methodNotAllowed();
    }

    if (!isSameOriginRequest(request)) {
      return jsonResponse({ error: 'Forbidden.' }, 403);
    }

    const clientIp = extractClientIp(request);
    const limitResult = rateLimiter.check(clientIp);
    if (!limitResult.allowed) {
      return jsonResponse({ error: 'Too many requests. Please try again later.' }, 429, {
        'Retry-After': String(limitResult.retryAfterSeconds),
      });
    }

    if (!isJsonContentType(request.headers.get('content-type'))) {
      return jsonResponse({ error: 'Content-Type must be application/json.' }, 415);
    }

    let rawBody: string;
    try {
      rawBody = await readBodyWithLimit(request, MAX_BODY_BYTES);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return jsonResponse({ error: 'Request body is too large.' }, 413);
      }
      return jsonResponse({ error: 'Unable to read request body.' }, 400);
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody) as unknown;
    } catch {
      return jsonResponse({ error: 'Invalid JSON body.' }, 400);
    }

    const parsedBody = AnalyzeRequestSchema.safeParse(parsedJson);
    if (!parsedBody.success) {
      return jsonResponse({ error: 'Invalid request payload.' }, 400);
    }

    const requestId = randomUUID();
    let analyzer: AiAnalyzer;
    if (deps.analyzer) {
      analyzer = deps.analyzer;
    } else {
      try {
        const env = getServerEnv();
        analyzer = createGeminiAnalyzer({
          apiKey: env.GEMINI_API_KEY,
          model: env.GEMINI_MODEL,
        });
      } catch (error) {
        if (error instanceof ServerConfigError) {
          const hasKey = Boolean(process.env['GEMINI_API_KEY']?.trim());
          const code: AiFailureCode = hasKey ? 'model_not_found' : 'key_missing';
          console.error(JSON.stringify({ event: 'ai_failure', requestId, code, httpStatus: 503 }));
          return jsonResponse({ error: 'Service unavailable.' }, 503);
        }
        console.error(
          JSON.stringify({ event: 'ai_failure', requestId, code: 'unknown', httpStatus: 500 }),
        );
        return jsonResponse({ error: 'Internal server error.' }, 500);
      }
    }

    const original = parsedBody.data.request;
    const normalised = normaliseRequest(original);
    const rulesItems = runRulesEngine(original);

    let aiRaw: unknown;
    let aiAvailable: boolean;
    let aiFailureCode: AiFailureCode | undefined;
    try {
      aiRaw = await analyzer.analyze({
        request: normalised,
        audience: parsedBody.data.audience,
      });
      aiAvailable = true;
    } catch (error) {
      const classified = classifyAiError(error);
      aiRaw = null;
      aiAvailable = false;
      aiFailureCode = classified.code;
      console.error(
        JSON.stringify({
          event: 'ai_failure',
          requestId,
          code: classified.code,
          httpStatus: classified.httpStatus,
        }),
      );
    }

    const result = validateAndMergeAnalysis({
      original,
      rulesItems,
      aiRaw,
      aiAvailable,
      ...(aiFailureCode !== undefined ? { aiFailureCode } : {}),
    });

    if (result.meta.aiUsed === false && aiFailureCode === undefined) {
      console.error(
        JSON.stringify({
          event: 'ai_failure',
          requestId,
          code: result.meta.aiStatus,
          httpStatus: null,
        }),
      );
    }

    return jsonResponse(result, 200);
  };
}

export const POST = createAnalyzeHandler();
export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
export const HEAD = methodNotAllowed;
