import { stripControlChars } from './sanitise.js';

export interface NormalisedText {
  readonly original: string;
  readonly text: string;
  readonly startMap: readonly number[];
  readonly endMap: readonly number[];
}

function isStrippedControlChar(ch: string): boolean {
  if (ch === '\t' || ch === '\n' || ch === '\r') {
    return false;
  }
  const code = ch.charCodeAt(0);
  return (code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f);
}

/**
 * Strips disallowed control characters while retaining an exact character-offset
 * map back to the unmodified original text.
 */
export function normaliseWithMap(original: string): NormalisedText {
  let text = '';
  const startMap: number[] = [];
  const endMap: number[] = [];

  for (let i = 0; i < original.length; i += 1) {
    const ch = original[i];
    if (ch === undefined || isStrippedControlChar(ch)) {
      continue;
    }
    text += ch;
    startMap.push(i);
    endMap.push(i + 1);
  }

  return { original, text, startMap, endMap };
}

export function normaliseRequest(original: string): string {
  return stripControlChars(original);
}
