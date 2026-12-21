import { DECISION_MAP, type DecisionId } from '../../shared/catalogue.js';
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
import { sanitiseField } from './sanitise.js';

export const AI_FALLBACK_WARNING =
  'AI check was unavailable. Only rule-based checks ran, and missing decisions could not be determined.';

const CAPPED_WARNING = 'Results were capped at 60 items.';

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
  let aiCounter = 1;

  for (const rawItem of parsedAi.data.items) {
    const located = findQuoteOffsets(input.original, rawItem.quote);
    if (!located) {
      droppedItems += 1;
      continue;
    }

    const title = sanitiseField(rawItem.title, MAX_TITLE_CHARS);
    const reason = sanitiseField(rawItem.reason, MAX_REASON_CHARS);
    if (title.length === 0 || reason.length === 0) {
      droppedItems += 1;
      continue;
    }

    validatedAiItems.push({
      id: `ai-item-${aiCounter}`,
      label: rawItem.label,
      category: rawItem.category,
      title,
      quote: located.quote,
      start: located.start,
      end: located.end,
      reason,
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

    const label = entry.status === 'settled' ? 'confirmed' : 'unclear';
    const titlePrefix = entry.status === 'settled' ? def.name : `${def.name} unclear`;
    validatedAiItems.push({
      id: `ai-decision-${decisionCounter}`,
      label,
      category: def.category,
      title: sanitiseField(titlePrefix, MAX_TITLE_CHARS),
      quote: located.quote,
      start: located.start,
      end: located.end,
      reason:
        cleanReason.length > 0
          ? cleanReason
          : entry.status === 'settled'
            ? `${def.name} is stated in the request.`
            : `${def.name} is mentioned but needs clarification.`,
      source: 'request',
      decisionId: entry.decisionId,
    });
    decisionCounter += 1;
  }

  // Put validated AI decision/item entries first so decision-linked items win exact-span ties,
  // while rules items retain crisp explanations for unmatched vague hits and literal patterns.
  const combined = [...input.rulesItems, ...validatedAiItems];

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
