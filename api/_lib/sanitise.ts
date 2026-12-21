const SCRIPT_BLOCK_REGEX = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
const STYLE_BLOCK_REGEX = /<style\b[^>]*>[\s\S]*?<\/style\s*>/gi;
const HTML_TAG_REGEX = /<[^>]+>/g;
const ANGLE_BRACKET_REGEX = /[<>]/g;
const WHITESPACE_RUN_REGEX = /\s+/g;

export function stripControlChars(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (ch === '\t' || ch === '\n' || ch === '\r') {
      out += ch;
      continue;
    }
    if ((code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f)) {
      continue;
    }
    out += ch;
  }
  return out;
}

export function stripHtml(text: string): string {
  return text
    .replace(SCRIPT_BLOCK_REGEX, '')
    .replace(STYLE_BLOCK_REGEX, '')
    .replace(HTML_TAG_REGEX, '')
    .replace(ANGLE_BRACKET_REGEX, '');
}

export function truncateCodePoints(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  let sliced = text.slice(0, maxLength);
  const lastCode = sliced.charCodeAt(sliced.length - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    sliced = sliced.slice(0, -1);
  }
  return sliced.trimEnd();
}

export function sanitiseField(text: string, maxLength: number): string {
  const cleaned = stripHtml(stripControlChars(text)).replace(WHITESPACE_RUN_REGEX, ' ').trim();
  return truncateCodePoints(cleaned, maxLength);
}
