import {
  AnalyzeResponseSchema,
  type AnalyzeRequest,
  type AnalyzeResponse,
} from '../../shared/schemas';

export type AnalyzeApiErrorKind =
  | 'rate_limited'
  | 'service_unavailable'
  | 'invalid_input'
  | 'forbidden'
  | 'server_error'
  | 'network_error';

export type AnalyzeApiResult =
  | { readonly ok: true; readonly data: AnalyzeResponse }
  | {
      readonly ok: false;
      readonly kind: AnalyzeApiErrorKind;
      readonly message: string;
      readonly retryAfterSeconds?: number;
    };

export async function analyzeRequest(payload: AnalyzeRequest): Promise<AnalyzeApiResult> {
  let response: Response;
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return {
      ok: false,
      kind: 'network_error',
      message: 'Could not reach the analysis service. Check your connection and try again.',
    };
  }

  if (response.status === 429) {
    const retryHeader = response.headers.get('retry-after');
    const parsedRetry = retryHeader !== null ? Number(retryHeader) : Number.NaN;
    const retryAfterSeconds =
      Number.isFinite(parsedRetry) && parsedRetry > 0 ? Math.ceil(parsedRetry) : undefined;
    return {
      ok: false,
      kind: 'rate_limited',
      message: retryAfterSeconds
        ? `Too many requests. Wait ${retryAfterSeconds} seconds and try again.`
        : 'Too many requests. Please wait a moment and try again.',
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    };
  }

  if (response.status === 503) {
    return {
      ok: false,
      kind: 'service_unavailable',
      message:
        'The analysis service is currently unavailable. Check server configuration and try again.',
    };
  }

  if (response.status === 403) {
    return {
      ok: false,
      kind: 'forbidden',
      message: 'Request was blocked by origin policy. Reload this page and try again.',
    };
  }

  if (response.status === 400 || response.status === 413 || response.status === 415) {
    return {
      ok: false,
      kind: 'invalid_input',
      message:
        'Your request could not be accepted. Check the text length (1–8,000 characters) and try again.',
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      kind: 'server_error',
      message: 'Analysis failed unexpectedly. Your text is still here — try again shortly.',
    };
  }

  let json: unknown;
  try {
    json = (await response.json()) as unknown;
  } catch {
    return {
      ok: false,
      kind: 'server_error',
      message: 'Received an unreadable response from the server. Try again shortly.',
    };
  }

  const parsed = AnalyzeResponseSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      kind: 'server_error',
      message: 'Received an unexpected response shape from the server. Try again shortly.',
    };
  }

  return { ok: true, data: parsed.data };
}
