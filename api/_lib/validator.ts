import { DECISION_CATALOGUE, DECISION_MAP, type DecisionId } from '../../shared/catalogue.js';
import {
  AiRawOutputSchema,
  MAX_ITEMS,
  MAX_REASON_CHARS,
  MAX_TITLE_CHARS,
  ReviewItemSchema,
  type AiFailureCode,
  type AnalyzeResponse,
  type ReviewItem,
} from '../../shared/schemas.js';
import { findQuoteOffsets } from './matcher.js';
import { findVagueTermInText, stripVagueTermsFromTitle } from './rules.js';
import { sanitiseField } from './sanitise.js';

export const AI_FALLBACK_WARNING =
  'AI check was unavailable. Only rule-based checks ran, and missing decisions could not be determined.';

const CAPPED_WARNING = 'Results were capped at 60 items.';

const CATALOGUE_NAMES_LOWER: ReadonlySet<string> = new Set(
  DECISION_CATALOGUE.flatMap((def) => [
    def.name.toLowerCase(),
    def.id.toLowerCase(),
    def.id.replaceAll('_', ' ').toLowerCase(),
  ]),
);

function isBareCatalogueName(title: string): boolean {
  const normalised = title
    .toLowerCase()
    .replace(/\s+(?:unclear|confirmed|not stated)$/i, '')
    .trim();
  return CATALOGUE_NAMES_LOWER.has(normalised);
}

function titleFromQuote(quote: string, stripVague: boolean): string {
  const base = sanitiseField(quote, MAX_TITLE_CHARS);
  const cleaned = stripVague ? stripVagueTermsFromTitle(base) : base;
  if (cleaned.length === 0) {
    return '';
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function sanitiseConfirmedTitle(
  rawTitle: string,
  locatedQuote: string,
  original: string,
  extraUnclearItems: ReviewItem[],
  nextUnclearId: () => string,
  category: ReviewItem['category'],
): {
  readonly label: 'confirmed' | 'unclear';
  readonly title: string;
  readonly reasonOverride?: string;
} {
  const candidate = isBareCatalogueName(rawTitle) ? titleFromQuote(locatedQuote, true) : rawTitle;
  const vagueInTitle = findVagueTermInText(candidate);

  if (vagueInTitle === null) {
    const fallbackTitle = candidate.length > 0 ? candidate : titleFromQuote(locatedQuote, true);
    if (fallbackTitle.length === 0) {
      return {
        label: 'unclear',
        title: sanitiseField(`Unclear term: "${locatedQuote}"`, MAX_TITLE_CHARS),
        reasonOverride: sanitiseField(
          `"${locatedQuote}" is subjective and cannot be marked Confirmed.`,
          MAX_REASON_CHARS,
        ),
      };
    }
    return { label: 'confirmed', title: fallbackTitle };
  }

  const vagueMatch = findQuoteOffsets(original, vagueInTitle);
  if (vagueMatch !== null) {
    extraUnclearItems.push({
      id: nextUnclearId(),
      label: 'unclear',
      category,
      title: sanitiseField(`Unclear term: "${vagueMatch.quote}"`, MAX_TITLE_CHARS),
      quote: vagueMatch.quote,
      start: vagueMatch.start,
      end: vagueMatch.end,
      reason: sanitiseField(
        `"${vagueMatch.quote}" is subjective and has no measurable meaning.`,
        MAX_REASON_CHARS,
      ),
      source: 'request',
      decisionId: null,
    });
  }

  const cleanedTitle = stripVagueTermsFromTitle(candidate);
  if (cleanedTitle.length === 0) {
    return {
      label: 'unclear',
      title: sanitiseField(`Unclear term: "${vagueInTitle}"`, MAX_TITLE_CHARS),
      reasonOverride: sanitiseField(
        `"${vagueInTitle}" is subjective and cannot be marked Confirmed.`,
        MAX_REASON_CHARS,
      ),
    };
  }

  return { label: 'confirmed', title: sanitiseField(cleanedTitle, MAX_TITLE_CHARS) };
}

function overlapRatio(a: ReviewItem, b: ReviewItem): number {
  if (a.start === null || a.end === null || b.start === null || b.end === null) {
    return 0;
  }
  const overlapStart = Math.max(a.start, b.start);
  const overlapEnd = Math.min(a.end, b.end);
  const overlap = Math.max(0, overlapEnd - overlapStart);
  if (overlap === 0) {
    return 0;
  }
  const shortest = Math.min(a.end - a.start, b.end - b.start);
  return shortest > 0 ? overlap / shortest : 0;
}

function isSameSpan(a: ReviewItem, b: ReviewItem): boolean {
  return a.start !== null && a.end !== null && a.start === b.start && a.end === b.end;
}

function preferItem(candidate: ReviewItem, existing: ReviewItem): ReviewItem {
  if (candidate.decisionId !== null && existing.decisionId === null) {
    return candidate;
  }
  if (existing.decisionId !== null && candidate.decisionId === null) {
    return existing;
  }
  if (isSameSpan(candidate, existing) && candidate.label !== existing.label) {
    return candidate.label === 'unclear' ? candidate : existing;
  }
  return existing;
}

function deduplicateItems(candidates: readonly ReviewItem[]): ReviewItem[] {
  const kept: ReviewItem[] = [];

  for (const candidate of candidates) {
    let duplicateIndex = -1;

    for (let i = 0; i < kept.length; i += 1) {
      const existing = kept[i];
      if (!existing) {
        continue;
      }

      if (candidate.decisionId !== null && candidate.decisionId === existing.decisionId) {
        duplicateIndex = i;
        break;
      }

      if (
        candidate.decisionId !== null &&
        existing.decisionId !== null &&
        candidate.decisionId !== existing.decisionId
      ) {
        continue;
      }

      if (candidate.label === 'missing' && existing.label === 'missing') {
        if (candidate.title.toLowerCase() === existing.title.toLowerCase()) {
          duplicateIndex = i;
          break;
        }
        continue;
      }

      if (candidate.label === 'missing' || existing.label === 'missing') {
        continue;
      }

      if (isSameSpan(candidate, existing)) {
        duplicateIndex = i;
        break;
      }

      if (candidate.label === existing.label && overlapRatio(candidate, existing) >= 0.6) {
        duplicateIndex = i;
        break;
      }
    }

    if (duplicateIndex === -1) {
      kept.push(candidate);
      continue;
    }

    const existing = kept[duplicateIndex];
    if (existing) {
      kept[duplicateIndex] = preferItem(candidate, existing);
    }
  }

  return kept;
}

function finaliseItems(rawItems: readonly ReviewItem[], warnings: string[]): ReviewItem[] {
  const deduped = deduplicateItems(rawItems);
  const nonMissing = deduped
    .filter((item) => item.label !== 'missing')
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const missing = deduped.filter((item) => item.label === 'missing');

  const ordered = [...nonMissing, ...missing];
  const valid: ReviewItem[] = [];

  for (const item of ordered) {
    const parsed = ReviewItemSchema.safeParse(item);
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }

  if (valid.length > MAX_ITEMS) {
    warnings.push(CAPPED_WARNING);
    return valid.slice(0, MAX_ITEMS);
  }

  return valid;
}

export interface ValidateAnalysisInput {
  readonly original: string;
  readonly rulesItems: readonly ReviewItem[];
  readonly aiRaw: unknown;
  readonly aiAvailable: boolean;
  readonly aiFailureCode?: AiFailureCode;
}

/**
 * Validates AI output against the fixed schema and original request text.
 * - Drops any Confirmed or Unclear item whose quote cannot be found in `original`.
 * - Builds Missing items strictly from catalogue decisions marked "not_stated".
 * - Merges with rule-based items, deduplicates overlaps, enforces length/HTML sanitisation,
 *   and caps the result at 60 items.
 * - Falls back to rules-only output with aiUsed: false when AI is unavailable or malformed.
 */
export function validateAndMergeAnalysis(input: ValidateAnalysisInput): AnalyzeResponse {
  const warnings: string[] = [];

  if (!input.aiAvailable) {
    warnings.push(AI_FALLBACK_WARNING);
    return {
      items: finaliseItems(input.rulesItems, warnings),
      meta: {
        aiUsed: false,
        aiStatus: input.aiFailureCode ?? 'unknown',
        droppedItems: 0,
        warnings,
      },
    };
  }

  const parsedAi = AiRawOutputSchema.safeParse(input.aiRaw);
  if (!parsedAi.success) {
    warnings.push(AI_FALLBACK_WARNING);
    return {
      items: finaliseItems(input.rulesItems, warnings),
      meta: {
        aiUsed: false,
        aiStatus: 'invalid_json',
        droppedItems: 0,
        warnings,
      },
    };
  }

  let droppedItems = 0;
  const validatedAiItems: ReviewItem[] = [];
  const extractedVagueItems: ReviewItem[] = [];
  let aiCounter = 1;
  let vagueSplitCounter = 1;
  const nextUnclearId = () => {
    const id = `ai-vague-${vagueSplitCounter}`;
    vagueSplitCounter += 1;
    return id;
  };

  for (const rawItem of parsedAi.data.items) {
    const located = findQuoteOffsets(input.original, rawItem.quote);
    if (!located) {
      droppedItems += 1;
      continue;
    }

    const cleanTitle = sanitiseField(rawItem.title, MAX_TITLE_CHARS);
    const cleanReason = sanitiseField(rawItem.reason, MAX_REASON_CHARS);
    if (cleanTitle.length === 0 || cleanReason.length === 0) {
      droppedItems += 1;
      continue;
    }

    let finalLabel: 'confirmed' | 'unclear' = rawItem.label;
    let finalTitle = isBareCatalogueName(cleanTitle)
      ? titleFromQuote(located.quote, rawItem.label === 'confirmed') || cleanTitle
      : cleanTitle;
    let finalReason = cleanReason;

    if (rawItem.label === 'confirmed') {
      const checked = sanitiseConfirmedTitle(
        cleanTitle,
        located.quote,
        input.original,
        extractedVagueItems,
        nextUnclearId,
        rawItem.category,
      );
      finalLabel = checked.label;
      finalTitle = checked.title;
      if (checked.reasonOverride) {
        finalReason = checked.reasonOverride;
      }
    }

    validatedAiItems.push({
      id: `ai-item-${aiCounter}`,
      label: finalLabel,
      category: rawItem.category,
      title: finalTitle,
      quote: located.quote,
      start: located.start,
      end: located.end,
      reason: finalReason,
      source: 'request',
      decisionId: null,
    });
    aiCounter += 1;
  }

  const seenDecisions = new Set<DecisionId>();
  let decisionCounter = 1;

  for (const entry of parsedAi.data.decisions) {
    if (seenDecisions.has(entry.decisionId)) {
      continue;
    }
    seenDecisions.add(entry.decisionId);

    const def = DECISION_MAP[entry.decisionId];
    const cleanReason = sanitiseField(entry.reason, MAX_REASON_CHARS);

    if (entry.status === 'not_stated') {
      validatedAiItems.push({
        id: `ai-decision-${decisionCounter}`,
        label: 'missing',
        category: def.category,
        title: sanitiseField(`${def.name} not stated`, MAX_TITLE_CHARS),
        quote: null,
        start: null,
        end: null,
        reason:
          cleanReason.length > 0 ? cleanReason : 'Not mentioned in the pasted project request.',
        source: 'request',
        decisionId: entry.decisionId,
      });
      decisionCounter += 1;
      continue;
    }

    if (entry.quote === null || entry.quote.trim().length === 0) {
      droppedItems += 1;
      continue;
    }

    const located = findQuoteOffsets(input.original, entry.quote);
    if (!located) {
      droppedItems += 1;
      continue;
    }

    const rawDecisionTitle = entry.title ? sanitiseField(entry.title, MAX_TITLE_CHARS) : '';
    const derivedTitle =
      rawDecisionTitle.length > 0 && !isBareCatalogueName(rawDecisionTitle)
        ? rawDecisionTitle
        : titleFromQuote(located.quote, entry.status === 'settled');

    let label: 'confirmed' | 'unclear' = entry.status === 'settled' ? 'confirmed' : 'unclear';
    let finalTitle =
      derivedTitle.length > 0 ? derivedTitle : sanitiseField(located.quote, MAX_TITLE_CHARS);
    let finalReason =
      cleanReason.length > 0
        ? cleanReason
        : entry.status === 'settled'
          ? 'Explicitly stated in the request.'
          : 'Mentioned in the request but needs clarification.';

    if (label === 'confirmed') {
      const checked = sanitiseConfirmedTitle(
        finalTitle,
        located.quote,
        input.original,
        extractedVagueItems,
        nextUnclearId,
        def.category,
      );
      label = checked.label;
      finalTitle = checked.title;
      if (checked.reasonOverride) {
        finalReason = checked.reasonOverride;
      }
    }

    validatedAiItems.push({
      id: `ai-decision-${decisionCounter}`,
      label,
      category: def.category,
      title: finalTitle,
      quote: located.quote,
      start: located.start,
      end: located.end,
      reason: finalReason,
      source: 'request',
      decisionId: entry.decisionId,
    });
    decisionCounter += 1;
  }

  // Merge rules items, validated AI items, and any vague items split out from Confirmed titles.
  const combined = [...input.rulesItems, ...validatedAiItems, ...extractedVagueItems];

  return {
    items: finaliseItems(combined, warnings),
    meta: {
      aiUsed: true,
      aiStatus: 'ok',
      droppedItems,
      warnings,
    },
  };
}
