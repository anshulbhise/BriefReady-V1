export interface QuoteMatch {
  readonly quote: string;
  readonly start: number;
  readonly end: number;
}

const SMART_SINGLE_QUOTE_REGEX = /[\u2018\u2019\u201A\u201B]/;
const SMART_DOUBLE_QUOTE_REGEX = /[\u201C\u201D\u201E\u201F]/;
const WHITESPACE_CHAR_REGEX = /\s/;

function isDisallowedControl(code: number): boolean {
  return (
    code !== 0x09 &&
    code !== 0x0a &&
    code !== 0x0d &&
    ((code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f))
  );
}

function normaliseChar(ch: string): string {
  if (SMART_SINGLE_QUOTE_REGEX.test(ch)) {
    return "'";
  }
  if (SMART_DOUBLE_QUOTE_REGEX.test(ch)) {
    return '"';
  }
  return ch.toLowerCase();
}

interface MappedString {
  readonly text: string;
  readonly starts: readonly number[];
  readonly ends: readonly number[];
}

function buildTolerantMap(input: string): MappedString {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let inWhitespace = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === undefined) {
      continue;
    }
    const code = ch.charCodeAt(0);
    if (isDisallowedControl(code)) {
      continue;
    }
    if (WHITESPACE_CHAR_REGEX.test(ch)) {
      if (text.length === 0) {
        continue;
      }
      if (inWhitespace) {
        const lastIdx = ends.length - 1;
        if (lastIdx >= 0) {
          ends[lastIdx] = i + 1;
        }
      } else {
        text += ' ';
        starts.push(i);
        ends.push(i + 1);
        inWhitespace = true;
      }
      continue;
    }

    inWhitespace = false;
    const lowered = normaliseChar(ch);
    for (let j = 0; j < lowered.length; j += 1) {
      const part = lowered[j];
      if (part === undefined) {
        continue;
      }
      text += part;
      starts.push(i);
      ends.push(i + 1);
    }
  }

  while (text.endsWith(' ')) {
    text = text.slice(0, -1);
    starts.pop();
    ends.pop();
  }

  return { text, starts, ends };
}

function normaliseNeedle(needle: string): string {
  return buildTolerantMap(needle).text;
}

/**
 * Finds a quote inside the original text, first checking for an exact substring
 * and then using tolerant matching (case-insensitive, collapsed whitespace,
 * normalised smart quotes, ignored control chars). Returns exact offsets into
 * `original`, or null if the quote is not a real substring.
 */
export function findQuoteOffsets(original: string, rawQuote: string): QuoteMatch | null {
  const trimmed = rawQuote.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const exactIndex = original.indexOf(trimmed);
  if (exactIndex !== -1) {
    const start = exactIndex;
    const end = exactIndex + trimmed.length;
    return {
      quote: original.slice(start, end),
      start,
      end,
    };
  }

  const needle = normaliseNeedle(trimmed);
  if (needle.length === 0) {
    return null;
  }

  const haystack = buildTolerantMap(original);
  const matchIndex = haystack.text.indexOf(needle);
  if (matchIndex === -1) {
    return null;
  }

  const start = haystack.starts[matchIndex];
  const end = haystack.ends[matchIndex + needle.length - 1];
  if (start === undefined || end === undefined || end <= start || end > original.length) {
    return null;
  }

  return {
    quote: original.slice(start, end),
    start,
    end,
  };
}
