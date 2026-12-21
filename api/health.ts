import { getServerEnv, ServerConfigError } from './_lib/env.js';
import { isSameOriginRequest, jsonResponse } from './_lib/http.js';

export function GET(request: Request): Response {
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }

  try {
    getServerEnv();
    return jsonResponse({ status: 'ok' }, 200);
  } catch (error) {
    if (error instanceof ServerConfigError) {
      return jsonResponse({ error: 'Service unavailable.' }, 503);
    }

    return jsonResponse({ error: 'Internal server error.' }, 500);
  }
}
