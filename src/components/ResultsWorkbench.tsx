import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { ReviewCategory } from '../../shared/catalogue';
import {
  MAX_REASON_CHARS,
  MAX_TITLE_CHARS,
  REVIEW_CATEGORIES,
  type AiStatusCode,
  type AnalyzeResponse,
  type ReviewItem,
} from '../../shared/schemas';
import { buildTextSegments } from '../lib/highlights';
import {
  CATEGORY_LABELS,
  getSourceTagLabel,
  STATUS_LABELS,
  type EditableReviewItem,
} from '../lib/types';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  EditIcon,
  HelpCircleIcon,
  PlusIcon,
  TrashIcon,
  UndoIcon,
} from './Icons';
import { StatusBadge } from './StatusBadge';

type FilterMode = 'all' | ReviewItem['label'];

interface DeletedEntry {
  readonly item: EditableReviewItem;
  readonly index: number;
}

interface ResultsWorkbenchProps {
  readonly originalRequest: string;
  readonly items: readonly EditableReviewItem[];
  readonly meta: AnalyzeResponse['meta'];
  readonly filter: FilterMode;
  readonly selectedItemId: string | null;
  readonly focusSignal: number;
  readonly onFilterChange: (next: FilterMode) => void;
  readonly onSelectItem: (id: string | null) => void;
  readonly onUpdateItem: (updated: EditableReviewItem) => void;
  readonly onAddItem: (newItem: EditableReviewItem) => void;
  readonly onDeleteItem: (id: string) => DeletedEntry | null;
  readonly onRestoreItem: (entry: DeletedEntry) => void;
}

const HIGHLIGHT_STYLES: Readonly<Record<'confirmed' | 'unclear', string>> = {
  confirmed: 'bg-confirmed-bg text-confirmed-text border-b-2 border-confirmed',
  unclear: 'bg-unclear-bg text-unclear-text border-b-2 border-unclear',
};

const AI_STATUS_MESSAGES: Readonly<Record<AiStatusCode, string>> = {
  ok: '',
  key_missing: 'The server is missing its AI API key configuration.',
  model_not_found: 'The configured AI model was not found or does not support JSON output.',
  auth_failed: 'The AI provider rejected the server API credentials.',
  quota_or_rate: 'The AI provider quota or rate limit was reached.',
  timeout: 'The AI check took too long and timed out.',
  blocked_response: 'The AI provider blocked the response for this request.',
  invalid_json: 'The AI provider returned an unreadable response.',
  network: 'Could not reach the AI provider over the network.',
  unknown: 'The AI check failed for an unknown reason.',
};

const ACTIVE_HIGHLIGHT_RING = 'ring-2 ring-focus ring-offset-1 ring-offset-surface';

interface EditDraft {
  readonly title: string;
  readonly reason: string;
  readonly label: ReviewItem['label'];
  readonly userAnswer: string;
}

export function ResultsWorkbench({
  originalRequest,
  items,
  meta,
  filter,
  selectedItemId,
  focusSignal,
  onFilterChange,
  onSelectItem,
  onUpdateItem,
  onAddItem,
  onDeleteItem,
  onRestoreItem,
}: ResultsWorkbenchProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [newLabel, setNewLabel] = useState<ReviewItem['label']>('confirmed');
  const [newCategory, setNewCategory] = useState<ReviewCategory>('deliverable');
  const [newTitle, setNewTitle] = useState('');
  const [newReason, setNewReason] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [deleted, setDeleted] = useState<DeletedEntry | null>(null);

  const itemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const highlightRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const counts = useMemo(() => {
    let confirmed = 0;
    let unclear = 0;
    let missing = 0;
    for (const item of items) {
      if (item.label === 'confirmed') confirmed += 1;
      else if (item.label === 'unclear') unclear += 1;
      else missing += 1;
    }
    return { all: items.length, confirmed, unclear, missing };
  }, [items]);

  const segments = useMemo(
    () => buildTextSegments(originalRequest, items),
    [originalRequest, items],
  );

  const visibleItems = useMemo(() => {
    if (filter === 'all') {
      return items;
    }
    return items.filter((item) => item.label === filter);
  }, [items, filter]);

  useEffect(() => {
    if (!selectedItemId) {
      return;
    }
    const highlightNode = highlightRefs.current[selectedItemId];
    if (highlightNode) {
      highlightNode.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedItemId]);

  useEffect(() => {
    if (focusSignal === 0 || !selectedItemId) {
      return;
    }
    requestAnimationFrame(() => {
      const cardNode = itemRefs.current[selectedItemId];
      if (cardNode) {
        cardNode.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        cardNode.focus();
      }
    });
  }, [focusSignal, selectedItemId]);

  function startEditing(item: EditableReviewItem) {
    setEditingId(item.id);
    setEditDraft({
      title: item.title,
      reason: item.reason,
      label: item.label,
      userAnswer: item.userAnswer ?? '',
    });
    setEditError(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditDraft(null);
    setEditError(null);
  }

  function handleSaveEdit(event: FormEvent<HTMLFormElement>, originalItem: EditableReviewItem) {
    event.preventDefault();
    if (!editDraft) {
      return;
    }

    const cleanTitle = editDraft.title.trim();
    const cleanReason = editDraft.reason.trim();
    const cleanAnswer = editDraft.userAnswer.trim();

    if (cleanTitle.length === 0) {
      setEditError('Enter a short title before saving.');
      return;
    }
    if (cleanReason.length === 0) {
      setEditError('Enter a short reason before saving.');
      return;
    }

    const promotingToConfirmed =
      (originalItem.label === 'missing' || originalItem.label === 'unclear') &&
      editDraft.label === 'confirmed';

    if (promotingToConfirmed && cleanAnswer.length === 0) {
      setEditError('Type the confirmed answer before changing this item to Confirmed.');
      return;
    }

    const nextSource = promotingToConfirmed ? 'user' : originalItem.source;
    const nextQuote = editDraft.label === 'missing' ? null : originalItem.quote;
    const nextStart = editDraft.label === 'missing' ? null : originalItem.start;
    const nextEnd = editDraft.label === 'missing' ? null : originalItem.end;

    const updated: EditableReviewItem = {
      ...originalItem,
      label: editDraft.label,
      title: cleanTitle.slice(0, MAX_TITLE_CHARS),
      reason: cleanReason.slice(0, MAX_REASON_CHARS),
      quote: nextQuote,
      start: nextStart,
      end: nextEnd,
      source: nextSource,
      edited: true,
      ...(cleanAnswer.length > 0 ? { userAnswer: cleanAnswer } : {}),
    };

    onUpdateItem(updated);
    setEditingId(null);
    setEditDraft(null);
    setEditError(null);
  }

  function handleManualAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = newTitle.trim();
    const cleanReason = newReason.trim();
    const cleanAnswer = newAnswer.trim();

    if (cleanTitle.length === 0) {
      setAddError('Enter a title for the new item.');
      return;
    }
    if (cleanReason.length === 0) {
      setAddError('Enter a short reason or note.');
      return;
    }
    if (newLabel === 'confirmed' && cleanAnswer.length === 0) {
      setAddError('Type the confirmed detail before adding a Confirmed item.');
      return;
    }

    const id = `user-item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const item: EditableReviewItem = {
      id,
      label: newLabel,
      category: newCategory,
      title: cleanTitle.slice(0, MAX_TITLE_CHARS),
      quote: null,
      start: null,
      end: null,
      reason: cleanReason.slice(0, MAX_REASON_CHARS),
      source: 'user',
      decisionId: null,
      edited: false,
      ...(cleanAnswer.length > 0 ? { userAnswer: cleanAnswer } : {}),
    };

    onAddItem(item);
    onFilterChange('all');
    setNewTitle('');
    setNewReason('');
    setNewAnswer('');
    setAddError(null);
    setAddOpen(false);
    onSelectItem(id);
  }

  function handleDelete(id: string) {
    const removed = onDeleteItem(id);
    if (removed) {
      setDeleted(removed);
      if (editingId === id) {
        cancelEditing();
      }
      if (selectedItemId === id) {
        onSelectItem(null);
      }
    }
  }

  function handleUndoDelete() {
    if (!deleted) {
      return;
    }
    onRestoreItem(deleted);
    onSelectItem(deleted.item.id);
    setDeleted(null);
  }

  function handleHighlightClick(itemIds: readonly string[]) {
    const targetId = itemIds[0];
    if (!targetId) {
      return;
    }
    onFilterChange('all');
    onSelectItem(targetId);
    requestAnimationFrame(() => {
      const node = itemRefs.current[targetId];
      if (node) {
        node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        node.focus();
      }
    });
  }

  function handleItemSelect(itemId: string) {
    onSelectItem(itemId);
    const highlightNode = highlightRefs.current[itemId];
    if (highlightNode) {
      highlightNode.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  const assignedHighlightIds = new Set<string>();

  return (
    <section
      aria-labelledby="results-heading"
      className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="results-heading" className="text-lg font-semibold text-ink">
            2. Review evidence and status
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Click an item to locate its quote, or click a highlight in the request to jump to its
            item.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen((prev) => !prev)}
          aria-expanded={addOpen}
          className="btn-secondary inline-flex items-center gap-1.5"
        >
          <PlusIcon className="h-4 w-4 shrink-0" />
          <span>{addOpen ? 'Close form' : 'Add item'}</span>
        </button>
      </div>

      {!meta.aiUsed && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[var(--radius-md)] border border-unclear-border bg-unclear-bg px-3.5 py-3 text-sm text-unclear-text"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold">AI check unavailable — showing rules-only results</p>
            <p className="mt-0.5">
              {AI_STATUS_MESSAGES[meta.aiStatus] || AI_STATUS_MESSAGES.unknown} Only rule-based
              checks ran, and missing decisions could not be determined.
            </p>
            <p className="mt-1 font-mono text-xs">Code: {meta.aiStatus}</p>
          </div>
        </div>
      )}

      {meta.aiUsed && (meta.droppedItems > 0 || meta.warnings.length > 0) && (
        <div
          role="status"
          className="mt-4 rounded-[var(--radius-md)] border border-border bg-surface-subtle px-3.5 py-2.5 text-sm text-ink-secondary"
        >
          {meta.droppedItems > 0 && (
            <p>
              Dropped {meta.droppedItems} {meta.droppedItems === 1 ? 'AI item' : 'AI items'} because
              the quote did not appear verbatim in your request.
            </p>
          )}
          {meta.warnings.map((warning) => (
            <p key={warning} className="mt-0.5">
              {warning}
            </p>
          ))}
        </div>
      )}

      <div
        className="mt-5 flex flex-wrap gap-2"
        role="group"
        aria-label="Filter review items by status"
      >
        <button
          type="button"
          aria-pressed={filter === 'confirmed'}
          onClick={() => onFilterChange(filter === 'confirmed' ? 'all' : 'confirmed')}
          className={`filter-pill ${
            filter === 'confirmed'
              ? 'border-confirmed bg-confirmed-bg text-confirmed-text ring-1 ring-confirmed'
              : 'border-confirmed-border bg-surface text-confirmed-text hover:bg-confirmed-bg'
          }`}
        >
          <CheckCircleIcon className="h-4 w-4 shrink-0" />
          <span>Confirmed</span>
          <span className="tabular-nums font-bold">{counts.confirmed}</span>
        </button>

        <button
          type="button"
          aria-pressed={filter === 'unclear'}
          onClick={() => onFilterChange(filter === 'unclear' ? 'all' : 'unclear')}
          className={`filter-pill ${
            filter === 'unclear'
              ? 'border-unclear bg-unclear-bg text-unclear-text ring-1 ring-unclear'
              : 'border-unclear-border bg-surface text-unclear-text hover:bg-unclear-bg'
          }`}
        >
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>Unclear</span>
          <span className="tabular-nums font-bold">{counts.unclear}</span>
        </button>

        <button
          type="button"
          aria-pressed={filter === 'missing'}
          onClick={() => onFilterChange(filter === 'missing' ? 'all' : 'missing')}
          className={`filter-pill ${
            filter === 'missing'
              ? 'border-missing bg-missing-bg text-missing-text ring-1 ring-missing'
              : 'border-missing-border bg-surface text-missing-text hover:bg-missing-bg'
          }`}
        >
          <HelpCircleIcon className="h-4 w-4 shrink-0" />
          <span>Missing</span>
          <span className="tabular-nums font-bold">{counts.missing}</span>
        </button>

        {filter !== 'all' && (
          <button
            type="button"
            onClick={() => onFilterChange('all')}
            className="filter-pill border-border-strong bg-surface text-ink hover:bg-surface-subtle"
          >
            <span>Show all</span>
            <span className="tabular-nums font-bold">{counts.all}</span>
          </button>
        )}
      </div>

      {addOpen && (
        <form
          onSubmit={handleManualAdd}
          className="mt-4 space-y-3 rounded-[var(--radius-md)] border border-border-strong bg-surface-subtle p-4"
        >
          <h3 className="text-sm font-semibold text-ink">Add manual review item</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="add-item-label" className="block text-xs font-medium text-ink">
                Status
              </label>
              <select
                id="add-item-label"
                value={newLabel}
                onChange={(event) => setNewLabel(event.target.value as ReviewItem['label'])}
                className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong px-2.5 py-1.5 text-sm text-ink"
              >
                <option value="confirmed">Confirmed</option>
                <option value="unclear">Unclear</option>
                <option value="missing">Missing</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-item-category" className="block text-xs font-medium text-ink">
                Category
              </label>
              <select
                id="add-item-category"
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value as ReviewCategory)}
                className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong px-2.5 py-1.5 text-sm text-ink"
              >
                {REVIEW_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="add-item-title" className="block text-xs font-medium text-ink">
              Title
            </label>
            <input
              id="add-item-title"
              type="text"
              maxLength={MAX_TITLE_CHARS}
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="For example: Hosting provider decided…"
              className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>
          {newLabel === 'confirmed' && (
            <div>
              <label htmlFor="add-item-answer" className="block text-xs font-medium text-ink">
                Confirmed answer (required)
              </label>
              <input
                id="add-item-answer"
                type="text"
                maxLength={MAX_REASON_CHARS}
                value={newAnswer}
                onChange={(event) => setNewAnswer(event.target.value)}
                placeholder="Type what was confirmed…"
                className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted"
              />
            </div>
          )}
          <div>
            <label htmlFor="add-item-reason" className="block text-xs font-medium text-ink">
              Reason or note
            </label>
            <input
              id="add-item-reason"
              type="text"
              maxLength={MAX_REASON_CHARS}
              value={newReason}
              onChange={(event) => setNewReason(event.target.value)}
              placeholder="Why this item matters…"
              className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>
          {addError && (
            <p role="alert" className="text-xs font-medium text-missing-text">
              {addError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary text-sm">
              Save item
            </button>
            <button
              type="button"
              onClick={() => {
                setAddOpen(false);
                setAddError(null);
              }}
              className="btn-secondary text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {deleted && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border-strong bg-surface-subtle px-3.5 py-2.5 text-sm text-ink"
        >
          <span className="min-w-0 truncate">Removed “{deleted.item.title}”.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:bg-canvas"
            >
              <UndoIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleted(null)}
              className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-ink-muted hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="rounded-[var(--radius-md)] border border-border bg-surface-subtle p-4 lg:sticky lg:top-4">
          <h3 className="text-sm font-semibold text-ink">Original request with highlights</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            Highlighted words link to items on the right.
          </p>
          <div className="mt-3 max-h-[34rem] overflow-y-auto whitespace-pre-wrap break-words rounded-[var(--radius-sm)] border border-border bg-surface p-4 text-sm leading-relaxed text-ink">
            {segments.map((segment) => {
              if (segment.highlightLabel === null) {
                return <span key={segment.key}>{segment.text}</span>;
              }
              const isSelected =
                selectedItemId !== null && segment.itemIds.includes(selectedItemId);
              const primaryId = segment.itemIds[0];
              const registerRef = primaryId !== undefined && !assignedHighlightIds.has(primaryId);
              if (registerRef) {
                assignedHighlightIds.add(primaryId);
              }

              return (
                <mark
                  key={segment.key}
                  className={`rounded-[2px] px-0.5 text-inherit ${HIGHLIGHT_STYLES[segment.highlightLabel]} ${
                    isSelected ? ACTIVE_HIGHLIGHT_RING : ''
                  }`}
                >
                  <button
                    ref={
                      registerRef
                        ? (node) => {
                            highlightRefs.current[primaryId] = node;
                          }
                        : undefined
                    }
                    type="button"
                    onClick={() => handleHighlightClick(segment.itemIds)}
                    className="inline cursor-pointer rounded-[2px] bg-transparent p-0 text-left font-[inherit] text-inherit"
                    aria-label={`Jump to review item for quote: ${segment.text}`}
                  >
                    {segment.text}
                  </button>
                </mark>
              );
            })}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">Review items ({visibleItems.length})</h3>
            {filter !== 'all' && (
              <span className="text-xs text-ink-muted">Filtered by {STATUS_LABELS[filter]}</span>
            )}
          </div>

          {visibleItems.length === 0 ? (
            <div className="mt-3 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-surface-subtle p-6 text-center text-sm text-ink-muted">
              No items match this filter.
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {visibleItems.map((item) => {
                const isSelected = selectedItemId === item.id;
                const isEditing = editingId === item.id && editDraft !== null;
                const promotingToConfirmed =
                  isEditing &&
                  (item.label === 'missing' || item.label === 'unclear') &&
                  editDraft.label === 'confirmed';

                return (
                  <li
                    key={item.id}
                    ref={(node) => {
                      itemRefs.current[item.id] = node;
                    }}
                    tabIndex={-1}
                    className={`rounded-[var(--radius-md)] border p-4 transition-colors duration-[var(--duration-fast)] ${
                      isSelected ? 'border-focus bg-accent-surface' : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label={item.label} />
                      <span className="rounded-[var(--radius-sm)] border border-border bg-surface-subtle px-2 py-0.5 text-xs text-ink-secondary">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      {(() => {
                        const sourceTag = getSourceTagLabel(item);
                        const sourceStyle =
                          sourceTag === 'Not stated'
                            ? 'border-border bg-surface-subtle text-ink-muted'
                            : 'border-border text-ink-muted';
                        return (
                          <span
                            className={`rounded-[var(--radius-sm)] border px-2 py-0.5 text-xs ${sourceStyle}`}
                          >
                            {sourceTag}
                          </span>
                        );
                      })()}
                      {item.edited && (
                        <span className="rounded-[var(--radius-sm)] border border-accent-text/40 bg-accent-surface px-2 py-0.5 text-xs font-medium text-accent-text">
                          Edited
                        </span>
                      )}
                    </div>

                    {isEditing ? (
                      <form
                        onSubmit={(event) => handleSaveEdit(event, item)}
                        className="mt-3 space-y-3"
                      >
                        <div>
                          <label
                            htmlFor={`edit-label-${item.id}`}
                            className="block text-xs font-medium text-ink"
                          >
                            Status
                          </label>
                          <select
                            id={`edit-label-${item.id}`}
                            value={editDraft.label}
                            onChange={(event) =>
                              setEditDraft({
                                ...editDraft,
                                label: event.target.value as ReviewItem['label'],
                              })
                            }
                            className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong px-2.5 py-1.5 text-sm text-ink"
                          >
                            <option value="confirmed">Confirmed</option>
                            <option value="unclear">Unclear</option>
                            <option value="missing">Missing</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-title-${item.id}`}
                            className="block text-xs font-medium text-ink"
                          >
                            Title
                          </label>
                          <input
                            id={`edit-title-${item.id}`}
                            type="text"
                            maxLength={MAX_TITLE_CHARS}
                            value={editDraft.title}
                            onChange={(event) =>
                              setEditDraft({ ...editDraft, title: event.target.value })
                            }
                            className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink"
                          />
                        </div>

                        {promotingToConfirmed && (
                          <div>
                            <label
                              htmlFor={`edit-answer-${item.id}`}
                              className="block text-xs font-medium text-ink"
                            >
                              Confirmed answer (required to mark Confirmed)
                            </label>
                            <input
                              id={`edit-answer-${item.id}`}
                              type="text"
                              maxLength={MAX_REASON_CHARS}
                              required
                              value={editDraft.userAnswer}
                              onChange={(event) =>
                                setEditDraft({ ...editDraft, userAnswer: event.target.value })
                              }
                              placeholder="Type the answer agreed with the requester…"
                              className="mt-1 block w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted"
                            />
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor={`edit-reason-${item.id}`}
                            className="block text-xs font-medium text-ink"
                          >
                            Reason
                          </label>
                          <textarea
                            id={`edit-reason-${item.id}`}
                            rows={2}
                            maxLength={MAX_REASON_CHARS}
                            value={editDraft.reason}
                            onChange={(event) =>
                              setEditDraft({ ...editDraft, reason: event.target.value })
                            }
                            className="mt-1 block w-full resize-y rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink"
                          />
                        </div>

                        {item.quote !== null && (
                          <div className="rounded-[var(--radius-sm)] border-l-2 border-border-strong bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
                            <span className="font-medium text-ink">Original quote: </span>“
                            {item.quote}”
                          </div>
                        )}

                        {editError && (
                          <p role="alert" className="text-xs font-medium text-missing-text">
                            {editError}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <button type="submit" className="btn-primary text-xs">
                            Save changes
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="btn-secondary text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="mt-2.5 flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => handleItemSelect(item.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-sm font-semibold text-ink break-words">
                              {item.title}
                            </p>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditing(item)}
                              aria-label={`Edit ${item.title}`}
                              className="icon-btn"
                            >
                              <EditIcon className="h-4 w-4 shrink-0" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              aria-label={`Delete ${item.title}`}
                              className="icon-btn hover:border-missing-border hover:text-missing-text"
                            >
                              <TrashIcon className="h-4 w-4 shrink-0" />
                            </button>
                          </div>
                        </div>

                        {item.quote !== null && (
                          <blockquote className="mt-2 rounded-[var(--radius-sm)] border-l-2 border-border-strong bg-surface-subtle px-3 py-1.5 text-xs text-ink-secondary break-words">
                            “{item.quote}”
                          </blockquote>
                        )}

                        {item.userAnswer && (
                          <p className="mt-2 text-xs text-ink">
                            <span className="font-semibold">Your answer: </span>
                            {item.userAnswer}
                          </p>
                        )}

                        <p className="mt-2 text-xs text-ink-muted break-words">{item.reason}</p>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
