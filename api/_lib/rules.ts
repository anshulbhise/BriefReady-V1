import type { ReviewCategory } from '../../shared/catalogue.js';
import { MAX_REASON_CHARS, MAX_TITLE_CHARS, type ReviewItem } from '../../shared/schemas.js';
import { normaliseWithMap, type NormalisedText } from './normalise.js';
import { sanitiseField } from './sanitise.js';

interface VagueTermRule {
  readonly term: string;
  readonly pattern: RegExp;
  readonly category: ReviewCategory;
  readonly explanation: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makePhraseRule(
  term: string,
  category: ReviewCategory,
  explanation: string,
  allowTrailingDot = false,
): VagueTermRule {
  const escaped = escapeRegExp(term);
  const suffix = allowTrailingDot ? '\\.?(?=\\s|$|[,;:!?\\])])' : '\\b';
  return {
    term,
    pattern: new RegExp(`\\b${escaped}${suffix}`, 'gi'),
    category,
    explanation,
  };
}

const VAGUE_TERM_RULES: readonly VagueTermRule[] = [
  makePhraseRule('to be decided', 'constraint', 'leaves a decision open without an owner or date.'),
  makePhraseRule('something like', 'design', 'is an open reference rather than a defined scope.'),
  makePhraseRule('user-friendly', 'design', 'is subjective and has no measurable meaning.'),
  makePhraseRule('user friendly', 'design', 'is subjective and has no measurable meaning.'),
  makePhraseRule('nice-looking', 'design', 'is subjective and has no measurable visual target.'),
  makePhraseRule('nice looking', 'design', 'is subjective and has no measurable visual target.'),
  makePhraseRule('high-quality', 'constraint', 'is subjective without acceptance criteria.'),
  makePhraseRule('high quality', 'constraint', 'is subjective without acceptance criteria.'),
  makePhraseRule('professional', 'design', 'is subjective and means different things to people.'),
  makePhraseRule('and so on', 'deliverable', 'leaves the list of items open-ended.'),
  makePhraseRule('as needed', 'constraint', 'leaves scope and boundaries undefined.'),
  makePhraseRule('not sure', 'constraint', 'signals an unresolved decision.'),
  makePhraseRule(
    'minimalist',
    'design',
    'is subjective and has no visual reference or constraint.',
  ),
  makePhraseRule('intuitive', 'design', 'is subjective and has no measurable usability target.'),
  makePhraseRule('beautiful', 'design', 'is subjective and has no concrete design reference.'),
  makePhraseRule('engaging', 'design', 'is subjective and has no measurable outcome.'),
  makePhraseRule('creative', 'design', 'is subjective and needs examples or constraints.'),
  makePhraseRule('scalable', 'technical', 'has no defined traffic, data, or growth target.'),
  makePhraseRule('polished', 'design', 'is subjective without agreed quality criteria.'),
  makePhraseRule('seamless', 'feature', 'is subjective without specifying user flows or limits.'),
  makePhraseRule('flexible', 'technical', 'leaves supported cases and limits unspecified.'),
  makePhraseRule('whatever', 'constraint', 'defers the decision instead of defining it.'),
  makePhraseRule('probably', 'constraint', 'expresses uncertainty rather than a firm requirement.'),
  makePhraseRule('minimal', 'design', 'is subjective and lacks specific scope boundaries.'),
  makePhraseRule('quickly', 'date', 'is not a deadline or concrete timeframe.'),
  makePhraseRule('modern', 'design', 'is subjective and has no measurable meaning.'),
  makePhraseRule('simple', 'design', 'is subjective and does not define what is excluded.'),
  makePhraseRule('robust', 'technical', 'has no measurable reliability or error target.'),
  makePhraseRule('clean', 'design', 'is subjective and needs concrete visual guidance.'),
  makePhraseRule('sleek', 'design', 'is subjective and has no concrete visual reference.'),
  makePhraseRule('maybe', 'constraint', 'expresses uncertainty rather than a firm requirement.'),
  makePhraseRule('later', 'date', 'gives no schedule or trigger for when it happens.'),
  makePhraseRule('easy', 'design', 'is subjective and has no measurable usability target.'),
  makePhraseRule('fast', 'technical', 'has no measurable performance target or metric.'),
  makePhraseRule('asap', 'date', 'is not a concrete deadline or launch date.'),
  makePhraseRule('soon', 'date', 'is not a concrete deadline or launch date.'),
  makePhraseRule('etc', 'deliverable', 'leaves the list of items open-ended.', true),
  makePhraseRule('tbd', 'constraint', 'leaves a decision open without an owner or date.'),
];

interface LiteralPatternRule {
  readonly name: string;
  readonly category: ReviewCategory;
  readonly pattern: RegExp;
  readonly titleFor: (match: string) => string;
  readonly reason: string;
}

const MONTH_PATTERN =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';

const LITERAL_PATTERN_RULES: readonly LiteralPatternRule[] = [
  {
    name: 'page_or_screen_count',
    category: 'deliverable',
    pattern: /\b\d{1,3}\s+(?:pages?|screens?)\b/gi,
    titleFor: (match) => `Scope count stated: ${match}`,
    reason: 'Explicit page or screen count stated literally in the request.',
  },
  {
    name: 'iso_date',
    category: 'date',
    pattern: /\b\d{4}-\d{2}-\d{2}\b/g,
    titleFor: (match) => `Explicit date: ${match}`,
    reason: 'Explicit calendar date stated literally in the request.',
  },
  {
    name: 'numeric_date',
    category: 'date',
    pattern: /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g,
    titleFor: (match) => `Explicit date: ${match}`,
    reason: 'Explicit numeric date stated literally in the request.',
  },
  {
    name: 'month_day_date',
    category: 'date',
    pattern: new RegExp(
      `\\b${MONTH_PATTERN}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b`,
      'gi',
    ),
    titleFor: (match) => `Explicit date: ${match}`,
    reason: 'Explicit date stated literally in the request.',
  },
  {
    name: 'day_month_date',
    category: 'date',
    pattern: new RegExp(
      `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_PATTERN}(?:,?\\s+\\d{4})?\\b`,
      'gi',
    ),
    titleFor: (match) => `Explicit date: ${match}`,
    reason: 'Explicit date stated literally in the request.',
  },
  {
    name: 'currency_prefix',
    category: 'budget',
    pattern:
      /(?:[$£€₹¥]|(?:\b(?:USD|EUR|GBP|INR)\s+))(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:[kKmM]\b)?(?:\s*[-–]\s*(?:[$£€₹¥]|(?:USD|EUR|GBP|INR)\s+)?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:[kKmM]\b)?)?/g,
    titleFor: (match) => `Amount stated: ${match}`,
    reason: 'Explicit money amount stated literally in the request.',
  },
  {
    name: 'currency_suffix',
    category: 'budget',
    pattern:
      /\b(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s*(?:USD|EUR|GBP|INR|dollars?|euros?|pounds?|rupees?)\b/gi,
    titleFor: (match) => `Amount stated: ${match}`,
    reason: 'Explicit money amount stated literally in the request.',
  },
];

function mapNormRange(
  mapped: NormalisedText,
  normStart: number,
  normEnd: number,
): { start: number; end: number; quote: string } | null {
  if (normEnd <= normStart) {
    return null;
  }
  const start = mapped.startMap[normStart];
  const end = mapped.endMap[normEnd - 1];
  if (start === undefined || end === undefined || end <= start) {
    return null;
  }
  return {
    start,
    end,
    quote: mapped.original.slice(start, end),
  };
}

function overlapsExisting(
  spans: readonly { start: number; end: number }[],
  start: number,
  end: number,
): boolean {
  return spans.some((span) => start < span.end && end > span.start);
}

const REPLY_CONTEXT_REGEX =
  /(?:let\s+(?:us|me)\s+know|get\s+back\s+to\s+(?:us|me)|reply|respond|message\s+(?:us|me)|email\s+(?:us|me)|call\s+(?:us|me)|update\s+(?:us|me)|reach\s+out|circle\s+back|send\s+(?:us|me)\s+(?:a\s+)?(?:quote|reply|response|update))\s+(?:[\w'’-]+\s+){0,2}$/i;

const REPLY_TIMING_TERMS: ReadonlySet<string> = new Set(['asap', 'soon', 'quickly']);

/**
 * Returns true when a timing word (ASAP, soon, quickly) modifies a reply or
 * communication phrase rather than a project delivery deadline.
 */
export function isReplyTimingContext(original: string, start: number, quote: string): boolean {
  const lowered = quote
    .trim()
    .toLowerCase()
    .replace(/[!.?,;:]+$/g, '');
  if (!REPLY_TIMING_TERMS.has(lowered)) {
    return REPLY_CONTEXT_REGEX.test(quote);
  }
  const lookbackStart = Math.max(0, start - 48);
  const prefix = original.slice(lookbackStart, start);
  return REPLY_CONTEXT_REGEX.test(prefix);
}

/**
 * Returns the first vague term found in `text` (preserving original casing), or null.
 */
export function findVagueTermInText(text: string): string | null {
  for (const rule of VAGUE_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    const match = rule.pattern.exec(text);
    if (match !== null) {
      return match[0];
    }
  }
  return null;
}

/**
 * Returns all unique vague terms found in `text` (preserving first-seen casing).
 */
export function findAllVagueTermsInText(text: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const rule of VAGUE_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null = rule.pattern.exec(text);
    while (match !== null) {
      const key = match[0].toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        terms.push(match[0]);
      }
      match = rule.pattern.exec(text);
    }
  }
  return terms;
}

/**
 * Removes vague terms from a Confirmed item title while preserving readable phrasing.
 */
export function stripVagueTermsFromTitle(title: string): string {
  let cleaned = title;
  for (const rule of VAGUE_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    cleaned = cleaned.replace(rule.pattern, ' ');
  }
  cleaned = cleaned
    .replace(/\s*[,;:–—-]+\s*(?=[,;:–—-]|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '')
    .trim();

  if (cleaned.length === 0) {
    return '';
  }

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Deterministic rule checks with no AI calls:
 * - Flags subjective/open-ended terms as Unclear with verbatim quotes and offsets.
 * - Flags literal counts ("N pages"/"N screens"), explicit dates, and money amounts as Confirmed.
 */
export function runRulesEngine(original: string): ReviewItem[] {
  const mapped = normaliseWithMap(original);
  const items: ReviewItem[] = [];
  const vagueSpans: { start: number; end: number }[] = [];
  const literalSpans: { start: number; end: number }[] = [];
  let counter = 1;

  for (const rule of VAGUE_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null = rule.pattern.exec(mapped.text);
    while (match !== null) {
      const normStart = match.index;
      const normEnd = normStart + match[0].length;
      const located = mapNormRange(mapped, normStart, normEnd);
      if (located && !overlapsExisting(vagueSpans, located.start, located.end)) {
        if (isReplyTimingContext(original, located.start, located.quote)) {
          match = rule.pattern.exec(mapped.text);
          continue;
        }
        vagueSpans.push({ start: located.start, end: located.end });
        items.push({
          id: `rule-unclear-${counter}`,
          label: 'unclear',
          category: rule.category,
          title: sanitiseField(`Unclear term: "${located.quote}"`, MAX_TITLE_CHARS),
          quote: located.quote,
          start: located.start,
          end: located.end,
          reason: sanitiseField(`"${located.quote}" ${rule.explanation}`, MAX_REASON_CHARS),
          source: 'request',
          decisionId: null,
        });
        counter += 1;
      }
      match = rule.pattern.exec(mapped.text);
    }
  }

  for (const rule of LITERAL_PATTERN_RULES) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null = rule.pattern.exec(mapped.text);
    while (match !== null) {
      const normStart = match.index;
      const normEnd = normStart + match[0].length;
      const located = mapNormRange(mapped, normStart, normEnd);
      if (located && !overlapsExisting(literalSpans, located.start, located.end)) {
        literalSpans.push({ start: located.start, end: located.end });
        items.push({
          id: `rule-confirmed-${counter}`,
          label: 'confirmed',
          category: rule.category,
          title: sanitiseField(rule.titleFor(located.quote), MAX_TITLE_CHARS),
          quote: located.quote,
          start: located.start,
          end: located.end,
          reason: sanitiseField(rule.reason, MAX_REASON_CHARS),
          source: 'request',
          decisionId: null,
        });
        counter += 1;
      }
      match = rule.pattern.exec(mapped.text);
    }
  }

  return items;
}
