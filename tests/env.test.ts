import { describe, expect, it } from 'vitest';
import { parseServerEnv, ServerConfigError } from '../api/_lib/env';

describe('parseServerEnv', () => {
  it('returns trimmed env values when all required variables are present', () => {
    const env = parseServerEnv({
      GEMINI_API_KEY: '  test-key-value  ',
      GEMINI_MODEL: '  gemini-example-model  ',
    });

    expect(env).toEqual({
      GEMINI_API_KEY: 'test-key-value',
      GEMINI_MODEL: 'gemini-example-model',
    });
  });

  it('throws a generic ServerConfigError when GEMINI_API_KEY is missing', () => {
    expect(() => parseServerEnv({ GEMINI_MODEL: 'gemini-example-model' })).toThrow(
      ServerConfigError,
    );
  });

  it('throws a generic ServerConfigError when GEMINI_MODEL is blank or whitespace', () => {
    expect(() => parseServerEnv({ GEMINI_API_KEY: 'test-key-value', GEMINI_MODEL: '   ' })).toThrow(
      ServerConfigError,
    );
  });

  it('does not leak secret values in the thrown error message', () => {
    const secret = 'TOP_SECRET_VALUE_SHOULD_NEVER_APPEAR';

    let caught: unknown;
    try {
      parseServerEnv({ GEMINI_API_KEY: secret, GEMINI_MODEL: '' });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ServerConfigError);
    expect((caught as Error).message).toBe('Server configuration error.');
    expect((caught as Error).message).not.toContain(secret);
  });
});
