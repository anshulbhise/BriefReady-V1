import {
  DECISION_CATALOGUE,
  DECISION_MAP,
  isDecisionApplicable,
  type DecisionId,
  type ProjectType,
} from '../../shared/catalogue.js';
import {
  AiRawOutputSchema,
  MAX_ITEMS,
  MAX_QUESTION_CHARS,
  MAX_REASON_CHARS,
  MAX_TITLE_CHARS,
  ReviewItemSchema,
  type AiFailureCode,
  type AnalyzeResponse,
  type ReviewItem,
} from '../../shared/schemas.js';
import { findQuoteOffsets } from './matcher.js';
import {
  findAllVagueTermsInText,
  findVagueTermInText,
  isReplyTimingContext,
  stripVagueTermsFromTitle,
} from './rules.js';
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

const GENERIC_TITLES_LOWER: ReadonlySet<string> = new Set([
  'item',
  'requirement',
  'requirements',
  'detail',
  'details',
  'note',
  'notes',
  'info',
  'information',
  'scope',
  'request',
  'project',
  'project request',
  'other',
  'unclear',
  'confirmed',
  'missing',
  'n/a',
  'na',
  'tbd',
  'unknown',
  'none',
]);

const STOP_WORDS: ReadonlySet<string> = new Set([
  'hi',
  'hey',
  'hello',
  'dear',
  'thanks',
  'thank',
  'regards',
  'best',
  'cheers',
  'please',
  'pls',
  'we',
  'us',
  'our',
  'ours',
  'i',
  'me',
  'my',
  'mine',
  'you',
  'your',
  'yours',
  'they',
  'them',
  'their',
  'theirs',
  'he',
  'him',
  'his',
  'she',
  'her',
  'hers',
  'it',
  'its',
  'this',
  'that',
  'these',
  'those',
  'need',
  'needs',
  'want',
  'wants',
  'would',
  'like',
  'love',
  'to',
  'a',
  'an',
  'the',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'can',
  'could',
  'should',
  'will',
  'just',
  'also',
  'very',
  'really',
  'and',
  'or',
  'but',
  'so',
  'for',
  'of',
  'on',
  'in',
  'at',
  'by',
  'with',
  'from',
  'let',
  'know',
  'get',
  'back',
  'reply',
  'respond',
  'message',
  'email',
  'call',
  'update',
]);

const UNCERTAIN_HEDGE_REGEX =
  /\b(?:maybe|perhaps|possibly|if\s+possible|hopefully|might|probably|ideally|try\s+to|trying\s+to)\b/i;

const RESPONSIBILITY_ACTION_REGEX =
  /\b(?:send\w*|suppl(?:y|ies|ied|ying)|provid\w*|deliver\w*|shar(?:e|es|ed|ing)|writ\w*|creat\w*|produc\w*|approv(?:e|es|ed|ing|al|ers?)|sign[\s-]*off|manag\w*|handl\w*|own\w*|grant\w*|maintain\w*|support\w*|review\w*|host\w*|deploy\w*|configur\w*|upload\w*|pay\w*|fund\w*|decid\w*|bug[\s-]*fix\w*)\b/i;

const NAMED_PARTY_REGEX =
  /\b(?:i|we|client|customer|requester|owner|team|manager|lead|developer|designer|agency|vendor|contractor|marketing|ops|admin|approver|stakeholder|founder|director|head|ceo|cto|pm)\b|\b[A-Z][a-z]{2,}\b/;

const DISALLOWED_QUESTION_PHRASES = [
  'ignore previous instructions',
  'system prompt',
  'could you clarify the exact requirement',
];

function isBareCatalogueName(title: string): boolean {
  const normalised = title
    .toLowerCase()
    .replace(/\s+(?:unclear|confirmed|not stated)$/i, '')
    .trim();
  return CATALOGUE_NAMES_LOWER.has(normalised);
}

function isGenericOrCatalogueTitle(title: string): boolean {
  const cleaned = title.toLowerCase().trim();
  return cleaned.length === 0 || GENERIC_TITLES_LOWER.has(cleaned) || isBareCatalogueName(cleaned);
}

function titleFromQuote(quote: string, stripVague: boolean): string {
  const base = sanitiseField(quote, MAX_TITLE_CHARS);
  const cleaned = stripVague ? stripVagueTermsFromTitle(base) : base;
  if (cleaned.length === 0) {
    return '';
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function repairOrDropTitle(
  rawTitle: string,
  locatedQuote: string,
  isConfirmed: boolean,
): string | null {
  const cleanTitle = sanitiseField(rawTitle, MAX_TITLE_CHARS);
  if (!isGenericOrCatalogueTitle(cleanTitle)) {
    return cleanTitle;
  }

  const repaired = titleFromQuote(locatedQuote, isConfirmed);
  if (repaired.length === 0 || isGenericOrCatalogueTitle(repaired)) {
    return null;
  }
  return repaired;
}

/**
 * Rejects quotes shorter than 4 chars or composed exclusively of greetings,
 * pronouns, and stop-words (e.g. "We need", "Hey!", "Let us know").
 */
export function isLowValueQuote(quote: string): boolean {
  const stripped = quote.trim().replace(/^[“”"'‘’`([\s]+|[“”"'‘’`)\].,;:!?\s]+$/g, '');
  if (stripped.length < 4) {
    return true;
  }

  const words = stripped
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) {
    return true;
  }

  return words.every((word) => STOP_WORDS.has(word));
}

/**
 * Rejects Responsibility items that lack both a named party and a concrete task.
 */
export function isValidResponsibility(item: {
  readonly category: ReviewItem['category'];
  readonly label: ReviewItem['label'];
  readonly title: string;
  readonly quote: string;
  readonly decisionId?: DecisionId | null;
}): boolean {
  if (item.category !== 'responsibility' || item.label === 'missing') {
    return true;
  }
  if (item.decisionId === 'post_launch_support') {
    return RESPONSIBILITY_ACTION_REGEX.test(`${item.title} ${item.quote}`);
  }
  const combined = `${item.title} ${item.quote}`;
  const hasParty = NAMED_PARTY_REGEX.test(item.quote) || NAMED_PARTY_REGEX.test(item.title);
  const hasTask = RESPONSIBILITY_ACTION_REGEX.test(combined);
  return hasParty && hasTask;
}

/**
 * Sanitises an optional AI-written clarification question.
 * Returns undefined if empty, too short, not ending in "?", containing HTML/URLs,
 * or matching disallowed boilerplate/injection phrases.
 */
export function sanitiseQuestion(raw: string | null | undefined): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const cleaned = sanitiseField(raw, MAX_QUESTION_CHARS);
  if (cleaned.length < 10 || !cleaned.endsWith('?')) {
    return undefined;
  }
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 3) {
    return undefined;
  }
  if (/https?:\/\//i.test(cleaned)) {
    return undefined;
  }
  const lowered = cleaned.toLowerCase();
  if (DISALLOWED_QUESTION_PHRASES.some((phrase) => lowered.includes(phrase))) {
    return undefined;
  }
  return cleaned;
}

function combineReasons(first: string, second: string): string {
  const cleanFirst = first.trim();
  const cleanSecond = second.trim();
  if (!cleanFirst) return sanitiseField(cleanSecond, MAX_REASON_CHARS);
  if (!cleanSecond) return sanitiseField(cleanFirst, MAX_REASON_CHARS);
  if (cleanFirst.toLowerCase().includes(cleanSecond.toLowerCase())) {
    return sanitiseField(cleanFirst, MAX_REASON_CHARS);
  }
  if (cleanSecond.toLowerCase().includes(cleanFirst.toLowerCase())) {
    return sanitiseField(cleanSecond, MAX_REASON_CHARS);
  }
  const sep = /[.!?]$/.test(cleanFirst) ? ' ' : '. ';
  return sanitiseField(`${cleanFirst}${sep}${cleanSecond}`, MAX_REASON_CHARS);
}

function appendVagueTermsToReason(reason: string, terms: readonly string[]): string {
  const missingTerms = terms.filter((term) => !reason.toLowerCase().includes(term.toLowerCase()));
  if (missingTerms.length === 0) {
    return reason;
  }
  const note =
    missingTerms.length === 1
      ? `Vague term: "${missingTerms[0]}".`
      : `Vague terms: ${missingTerms.map((t) => `"${t}"`).join(', ')}.`;
  return combineReasons(reason, note);
}

function rangesOverlap(a: ReviewItem, b: ReviewItem): boolean {
  if (a.start === null || a.end === null || b.start === null || b.end === null) {
    return false;
  }
  return a.start < b.end && b.start < a.end;
}

function isRuleItem(item: ReviewItem): boolean {
  return item.id.startsWith('rule-');
}

function applyConfirmedHonestyChecks(
  label: 'confirmed' | 'unclear',
  title: string,
  locatedQuote: string,
  reason: string,
): {
  readonly label: 'confirmed' | 'unclear';
  readonly title: string;
  readonly reason: string;
} {
  if (label !== 'confirmed') {
    const terms = findAllVagueTermsInText(locatedQuote);
    return {
      label: 'unclear',
      title,
      reason: terms.length > 0 ? appendVagueTermsToReason(reason, terms) : reason,
    };
  }

  const hedgeMatch = UNCERTAIN_HEDGE_REGEX.exec(locatedQuote) ?? UNCERTAIN_HEDGE_REGEX.exec(title);
  if (hedgeMatch !== null) {
    const hedgeTerm = hedgeMatch[0];
    const hedgedReason = reason.toLowerCase().includes(hedgeTerm.toLowerCase())
      ? reason
      : combineReasons(reason, `Hedged with "${hedgeTerm}", so it is not confirmed.`);
    return {
      label: 'unclear',
      title,
      reason: hedgedReason,
    };
  }

  const vagueTerms = findAllVagueTermsInText(title);
  if (vagueTerms.length === 0) {
    return { label: 'confirmed', title, reason };
  }

  // Keep one item with zero overlaps: demote to Unclear with vague terms noted in reason.
  return {
    label: 'unclear',
    title,
    reason: appendVagueTermsToReason(reason, vagueTerms),
  };
}

function choosePreferredTitle(primary: ReviewItem, secondary: ReviewItem): string {
  const primaryBad =
    isRuleItem(primary) ||
    isGenericOrCatalogueTitle(primary.title) ||
    primary.title.toLowerCase().startsWith('unclear term:');
  const secondaryBad =
    isRuleItem(secondary) ||
    isGenericOrCatalogueTitle(secondary.title) ||
    secondary.title.toLowerCase().startsWith('unclear term:');

  if (!primaryBad && secondaryBad) return primary.title;
  if (primaryBad && !secondaryBad) return secondary.title;
  return primary.title;
}

function mergeTwoOverlappingItems(a: ReviewItem, b: ReviewItem, original: string): ReviewItem {
  const start = Math.min(a.start ?? 0, b.start ?? 0);
  const end = Math.max(a.end ?? 0, b.end ?? 0);
  const widerQuote = original.slice(start, end);

  const label: 'confirmed' | 'unclear' =
    a.label === 'unclear' || b.label === 'unclear' ? 'unclear' : 'confirmed';

  const aSpan = (a.end ?? 0) - (a.start ?? 0);
  const bSpan = (b.end ?? 0) - (b.start ?? 0);

  const primary =
    a.decisionId !== null && b.decisionId === null
      ? a
      : b.decisionId !== null && a.decisionId === null
        ? b
        : !isRuleItem(a) && isRuleItem(b)
          ? a
          : isRuleItem(a) && !isRuleItem(b)
            ? b
            : aSpan >= bSpan
              ? a
              : b;
  const secondary = primary === a ? b : a;

  const baseTitle = choosePreferredTitle(primary, secondary);
  const finalTitle =
    label === 'confirmed' && findVagueTermInText(baseTitle) !== null
      ? stripVagueTermsFromTitle(baseTitle) || baseTitle
      : baseTitle;

  const combinedReason = combineReasons(primary.reason, secondary.reason);
  const finalReason =
    label === 'unclear'
      ? appendVagueTermsToReason(combinedReason, findAllVagueTermsInText(widerQuote))
      : combinedReason;

  const question = label === 'unclear' ? (primary.question ?? secondary.question) : undefined;

  return {
    id: primary.id,
    label,
    category: primary.category,
    title: sanitiseField(finalTitle, MAX_TITLE_CHARS),
    quote: widerQuote,
    start,
    end,
    reason: finalReason,
    source: primary.source,
    decisionId: primary.decisionId ?? secondary.decisionId,
    ...(question !== undefined ? { question } : {}),
  };
}

/**
 * Merges any overlapping or nested non-Missing items until zero overlaps remain.
 * Keeps the wider quote, the more cautious label (unclear beats confirmed), and
 * combines reasons.
 */
export function mergeOverlappingItems(
  items: readonly ReviewItem[],
  original: string,
): ReviewItem[] {
  const working = items
    .filter((item) => item.label !== 'missing')
    .sort((a, b) => {
      const startDiff = (a.start ?? 0) - (b.start ?? 0);
      if (startDiff !== 0) return startDiff;
      return (b.end ?? 0) - (a.end ?? 0);
    });

  let mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    for (let i = 0; i < working.length; i += 1) {
      const current = working[i];
      if (!current) continue;
      for (let j = i + 1; j < working.length; j += 1) {
        const other = working[j];
        if (!other) continue;
        if (rangesOverlap(current, other)) {
          working[i] = mergeTwoOverlappingItems(current, other, original);
          working.splice(j, 1);
          mergedAny = true;
          break;
        }
      }
      if (mergedAny) break;
    }
  }

  return working.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
}

function attachAndFilterRuleItems(
  rulesItems: readonly ReviewItem[],
  aiItems: readonly ReviewItem[],
): { readonly updatedAiItems: ReviewItem[]; readonly remainingRuleItems: ReviewItem[] } {
  const updatedAiItems = aiItems.map((item) => ({ ...item }));
  const remainingRuleItems: ReviewItem[] = [];

  for (const ruleItem of rulesItems) {
    if (ruleItem.label === 'unclear') {
      const containingIdx = updatedAiItems.findIndex((ai) => rangesOverlap(ai, ruleItem));
      if (containingIdx !== -1) {
        const target = updatedAiItems[containingIdx];
        if (target && ruleItem.quote) {
          updatedAiItems[containingIdx] = {
            ...target,
            label: 'unclear',
            reason: appendVagueTermsToReason(target.reason, [ruleItem.quote]),
          };
        }
        continue;
      }
      remainingRuleItems.push(ruleItem);
      continue;
    }

    if (ruleItem.label === 'confirmed') {
      const coveredByAi = updatedAiItems.some((ai) => rangesOverlap(ai, ruleItem));
      if (coveredByAi) {
        continue;
      }
      remainingRuleItems.push(ruleItem);
    }
  }

  return { updatedAiItems, remainingRuleItems };
}

function deduplicateMissingItems(
  missingItems: readonly ReviewItem[],
  settledDecisionIds: ReadonlySet<DecisionId>,
): ReviewItem[] {
  const seenDecisions = new Set<DecisionId>();
  const seenTitles = new Set<string>();
  const kept: ReviewItem[] = [];

  for (const item of missingItems) {
    if (item.decisionId !== null) {
      if (settledDecisionIds.has(item.decisionId) || seenDecisions.has(item.decisionId)) {
        continue;
      }
      seenDecisions.add(item.decisionId);
    }
    const titleKey = item.title.toLowerCase();
    if (seenTitles.has(titleKey)) {
      continue;
    }
    seenTitles.add(titleKey);
    kept.push(item);
  }

  return kept;
}

function finaliseItems(
  nonMissingItems: readonly ReviewItem[],
  missingItems: readonly ReviewItem[],
  original: string,
  warnings: string[],
): ReviewItem[] {
  const mergedNonMissing = mergeOverlappingItems(nonMissingItems, original);
  const coveredDecisions = new Set<DecisionId>();
  for (const item of mergedNonMissing) {
    if (item.decisionId !== null) {
      coveredDecisions.add(item.decisionId);
    }
  }
  const dedupedMissing = deduplicateMissingItems(missingItems, coveredDecisions);
  const ordered = [...mergedNonMissing, ...dedupedMissing];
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
 * - Drops hallucinated quotes, low-value stop-word quotes, reply-timing ASAP hits,
 *   empty/generic titles, and incomplete Responsibility items.
 * - Enforces static project-type applicability so irrelevant decisions never become Missing.
 * - Attaches rule-engine vague terms into containing AI items and drops duplicate
 *   standalone date / page-count rule hits covered by AI items.
 * - Merges all overlapping spans (zero overlaps guaranteed; Unclear beats Confirmed).
 * - Sanitises optional AI-written questions (<=200 chars, ends with "?").
 * - Falls back to rules-only output with aiUsed: false when AI is unavailable or malformed.
 */
export function validateAndMergeAnalysis(input: ValidateAnalysisInput): AnalyzeResponse {
  const warnings: string[] = [];

  if (!input.aiAvailable) {
    warnings.push(AI_FALLBACK_WARNING);
    return {
      items: finaliseItems(input.rulesItems, [], input.original, warnings),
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
      items: finaliseItems(input.rulesItems, [], input.original, warnings),
      meta: {
        aiUsed: false,
        aiStatus: 'invalid_json',
        droppedItems: 0,
        warnings,
      },
    };
  }

  const projectType: ProjectType = parsedAi.data.projectType ?? 'other';
  let droppedItems = 0;
  const aiNonMissing: ReviewItem[] = [];
  const aiMissing: ReviewItem[] = [];
  let aiCounter = 1;

  for (const rawItem of parsedAi.data.items) {
    const located = findQuoteOffsets(input.original, rawItem.quote);
    if (!located) {
      droppedItems += 1;
      continue;
    }

    if (
      isLowValueQuote(located.quote) ||
      isReplyTimingContext(input.original, located.start, located.quote)
    ) {
      droppedItems += 1;
      continue;
    }

    const cleanReason = sanitiseField(rawItem.reason, MAX_REASON_CHARS);
    if (cleanReason.length === 0) {
      droppedItems += 1;
      continue;
    }

    const repairedTitle = repairOrDropTitle(
      rawItem.title,
      located.quote,
      rawItem.label === 'confirmed',
    );
    if (!repairedTitle) {
      droppedItems += 1;
      continue;
    }

    const checked = applyConfirmedHonestyChecks(
      rawItem.label,
      repairedTitle,
      located.quote,
      cleanReason,
    );

    if (
      !isValidResponsibility({
        category: rawItem.category,
        label: checked.label,
        title: checked.title,
        quote: located.quote,
      })
    ) {
      droppedItems += 1;
      continue;
    }

    const question = checked.label === 'unclear' ? sanitiseQuestion(rawItem.question) : undefined;

    aiNonMissing.push({
      id: `ai-item-${aiCounter}`,
      label: checked.label,
      category: rawItem.category,
      title: checked.title,
      quote: located.quote,
      start: located.start,
      end: located.end,
      reason: checked.reason,
      source: 'request',
      decisionId: null,
      ...(question !== undefined ? { question } : {}),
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

    if (entry.status === 'not_applicable' || !isDecisionApplicable(projectType, entry.decisionId)) {
      continue;
    }

    const def = DECISION_MAP[entry.decisionId];
    const cleanReason = sanitiseField(entry.reason, MAX_REASON_CHARS);

    if (entry.status === 'not_stated') {
      const question = sanitiseQuestion(entry.question);
      aiMissing.push({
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
        ...(question !== undefined ? { question } : {}),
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

    if (
      isLowValueQuote(located.quote) ||
      isReplyTimingContext(input.original, located.start, located.quote)
    ) {
      droppedItems += 1;
      continue;
    }

    const repairedTitle = repairOrDropTitle(
      entry.title ?? '',
      located.quote,
      entry.status === 'settled',
    );
    if (!repairedTitle) {
      droppedItems += 1;
      continue;
    }

    const initialLabel: 'confirmed' | 'unclear' =
      entry.status === 'settled' ? 'confirmed' : 'unclear';
    const initialReason =
      cleanReason.length > 0
        ? cleanReason
        : entry.status === 'settled'
          ? 'Explicitly stated in the request.'
          : 'Mentioned in the request but needs clarification.';

    const checked = applyConfirmedHonestyChecks(
      initialLabel,
      repairedTitle,
      located.quote,
      initialReason,
    );

    if (
      !isValidResponsibility({
        category: def.category,
        label: checked.label,
        title: checked.title,
        quote: located.quote,
        decisionId: entry.decisionId,
      })
    ) {
      droppedItems += 1;
      continue;
    }

    const question = checked.label === 'unclear' ? sanitiseQuestion(entry.question) : undefined;

    aiNonMissing.push({
      id: `ai-decision-${decisionCounter}`,
      label: checked.label,
      category: def.category,
      title: checked.title,
      quote: located.quote,
      start: located.start,
      end: located.end,
      reason: checked.reason,
      source: 'request',
      decisionId: entry.decisionId,
      ...(question !== undefined ? { question } : {}),
    });
    decisionCounter += 1;
  }

  const { updatedAiItems, remainingRuleItems } = attachAndFilterRuleItems(
    input.rulesItems,
    aiNonMissing,
  );
  const combinedNonMissing = [...updatedAiItems, ...remainingRuleItems];

  return {
    items: finaliseItems(combinedNonMissing, aiMissing, input.original, warnings),
    meta: {
      aiUsed: true,
      aiStatus: 'ok',
      droppedItems,
      warnings,
      projectType,
    },
  };
}
