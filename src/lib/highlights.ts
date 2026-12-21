import type { EditableReviewItem } from './types';

export interface TextSegment {
  readonly key: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly highlightLabel: 'confirmed' | 'unclear' | null;
  readonly itemIds: readonly string[];
}

/**
 * Splits `original` into contiguous non-overlapping React text segments from
 * item character offsets. Concatenating every segment's `text` always equals
 * `original` exactly, without using HTML strings or dangerouslySetInnerHTML.
 */
export function buildTextSegments(
  original: string,
  items: readonly EditableReviewItem[],
): TextSegment[] {
  if (original.length === 0) {
    return [];
  }

  const validSpans = items
    .filter(
      (
        item,
      ): item is EditableReviewItem & {
        label: 'confirmed' | 'unclear';
        start: number;
        end: number;
      } =>
        item.label !== 'missing' &&
        item.start !== null &&
        item.end !== null &&
        item.start >= 0 &&
        item.end <= original.length &&
        item.end > item.start,
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);

  if (validSpans.length === 0) {
    return [
      {
        key: `seg-0-${original.length}`,
        start: 0,
        end: original.length,
        text: original,
        highlightLabel: null,
        itemIds: [],
      },
    ];
  }

  const boundaries = new Set<number>([0, original.length]);
  for (const span of validSpans) {
    boundaries.add(span.start);
    boundaries.add(span.end);
  }

  const sortedPoints = Array.from(boundaries).sort((a, b) => a - b);
  const segments: TextSegment[] = [];

  for (let i = 0; i < sortedPoints.length - 1; i += 1) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (start === undefined || end === undefined || end <= start) {
      continue;
    }

    const covering = validSpans.filter((span) => span.start <= start && span.end >= end);
    if (covering.length === 0) {
      segments.push({
        key: `seg-${start}-${end}`,
        start,
        end,
        text: original.slice(start, end),
        highlightLabel: null,
        itemIds: [],
      });
      continue;
    }

    // Prefer the more cautious label when confirmed and unclear spans overlap.
    const highlightLabel: 'confirmed' | 'unclear' = covering.some((s) => s.label === 'unclear')
      ? 'unclear'
      : 'confirmed';

    // Order item IDs so the tightest matching span comes first when clicked.
    const orderedIds = [...covering]
      .sort((a, b) => a.end - a.start - (b.end - b.start))
      .map((item) => item.id);

    segments.push({
      key: `seg-${start}-${end}`,
      start,
      end,
      text: original.slice(start, end),
      highlightLabel,
      itemIds: orderedIds,
    });
  }

  return segments;
}
