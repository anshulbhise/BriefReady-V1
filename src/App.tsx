import { useMemo, useRef, useState } from 'react';
import type { AnalyzeRequest, AnalyzeResponse, ReviewItem } from '../shared/schemas';
import { BriefAndChecklist } from './components/BriefAndChecklist';
import { ShieldIcon } from './components/Icons';
import { QuestionsPanel } from './components/QuestionsPanel';
import { ReadinessPanel } from './components/ReadinessPanel';
import { RequestInput } from './components/RequestInput';
import { ResultsWorkbench } from './components/ResultsWorkbench';
import { SkeletonLoader } from './components/SkeletonLoader';
import type { ExampleRequest } from './data/examples';
import { analyzeRequest } from './lib/api';
import { buildBrief } from './lib/brief';
import { generateQuestions } from './lib/questions';
import { calculateReadiness } from './lib/readiness';
import type { AudiencePreset, EditableReviewItem, QuestionItem } from './lib/types';

function mergeQuestionsWithEdits(
  generated: readonly QuestionItem[],
  previous: readonly QuestionItem[],
): QuestionItem[] {
  const previousById = new Map(previous.map((q) => [q.id, q]));
  const previousOrder = new Map(previous.map((q, index) => [q.id, index]));

  const merged = generated.map((item) => {
    const existing = previousById.get(item.id);
    if (existing?.edited) {
      return {
        ...item,
        text: existing.text,
        edited: true,
      };
    }
    return item;
  });

  return merged.sort((a, b) => {
    const aPos = previousOrder.get(a.id);
    const bPos = previousOrder.get(b.id);
    if (aPos !== undefined && bPos !== undefined) {
      return aPos - bPos;
    }
    if (aPos !== undefined) return -1;
    if (bPos !== undefined) return 1;
    return 0;
  });
}

function buildAudiencePayload(
  preset: AudiencePreset,
  note: string,
): AnalyzeRequest['audience'] | undefined {
  const cleanNote = note.trim();
  const whoLabel = preset === null ? undefined : preset.charAt(0).toUpperCase() + preset.slice(1);

  if (!whoLabel && cleanNote.length === 0) {
    return undefined;
  }

  return {
    ...(whoLabel ? { who: whoLabel } : {}),
    ...(cleanNote.length > 0 ? { purpose: cleanNote } : {}),
  };
}

export function App() {
  const [requestText, setRequestText] = useState('');
  const [audiencePreset, setAudiencePreset] = useState<AudiencePreset>(null);
  const [audienceNote, setAudienceNote] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<{ kind: string; message: string } | null>(null);

  const [analysedRequest, setAnalysedRequest] = useState<string | null>(null);
  const [meta, setMeta] = useState<AnalyzeResponse['meta'] | null>(null);
  const [items, setItems] = useState<EditableReviewItem[]>([]);
  const [filter, setFilter] = useState<'all' | ReviewItem['label']>('all');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);

  const [manualBriefText, setManualBriefText] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [questionOverrides, setQuestionOverrides] = useState<QuestionItem[]>([]);

  const resultsRef = useRef<HTMLDivElement>(null);

  const hasResults = analysedRequest !== null && meta !== null;

  const readinessPhases = useMemo(
    () => calculateReadiness(items, meta?.aiUsed ?? true),
    [items, meta?.aiUsed],
  );
  const generatedBrief = useMemo(() => buildBrief(items), [items]);
  const briefText = manualBriefText ?? generatedBrief.text;
  const isBriefEdited = manualBriefText !== null;

  const questions = useMemo(() => {
    const generated = generateQuestions(items, audiencePreset);
    return mergeQuestionsWithEdits(generated, questionOverrides);
  }, [items, audiencePreset, questionOverrides]);

  function handleLoadExample(example: ExampleRequest) {
    setRequestText(example.request);
    setValidationError(null);
    setApiError(null);
    if (example.audience?.purpose) {
      setAudienceNote(example.audience.purpose);
    }
    if (example.audience?.who) {
      setAudiencePreset('client');
    }
  }

  async function handleAnalyze() {
    const trimmed = requestText.trim();
    if (trimmed.length === 0) {
      setValidationError('Paste a project request before running analysis.');
      setApiError(null);
      return;
    }

    if (requestText.length > 8000) {
      setValidationError('Requests must be 8,000 characters or fewer.');
      setApiError(null);
      return;
    }

    setValidationError(null);
    setApiError(null);
    setIsLoading(true);

    const audience = buildAudiencePayload(audiencePreset, audienceNote);
    const payload: AnalyzeRequest = {
      request: requestText,
      ...(audience ? { audience } : {}),
    };

    const result = await analyzeRequest(payload);
    setIsLoading(false);

    if (!result.ok) {
      setApiError({ kind: result.kind, message: result.message });
      return;
    }

    const editableItems: EditableReviewItem[] = result.data.items.map((item) => ({
      ...item,
      edited: false,
    }));

    setAnalysedRequest(requestText);
    setMeta(result.data.meta);
    setItems(editableItems);
    setFilter('all');
    setSelectedItemId(editableItems[0]?.id ?? null);
    setManualBriefText(null);
    setCheckedIds(new Set());
    setQuestionOverrides([]);

    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }

  function handleUpdateItem(updated: EditableReviewItem) {
    setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  }

  function handleAddItem(newItem: EditableReviewItem) {
    setItems((prev) => [...prev, newItem]);
  }

  function handleDeleteItem(id: string): { item: EditableReviewItem; index: number } | null {
    const index = items.findIndex((item) => item.id === id);
    const item = items[index];
    if (index === -1 || !item) {
      return null;
    }
    setItems((prev) => prev.filter((entry) => entry.id !== id));
    return { item, index };
  }

  function handleRestoreItem(entry: { item: EditableReviewItem; index: number }) {
    setItems((prev) => {
      const next = [...prev];
      const insertAt = Math.min(Math.max(0, entry.index), next.length);
      next.splice(insertAt, 0, entry.item);
      return next;
    });
  }

  function handleToggleChecklistItem(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleUpdateQuestion(id: string, text: string) {
    setQuestionOverrides(
      questions.map((question) =>
        question.id === id ? { ...question, text, edited: true } : question,
      ),
    );
  }

  function handleMoveQuestion(id: string, direction: 'up' | 'down') {
    const currentIndex = questions.findIndex((q) => q.id === id);
    const current = questions[currentIndex];
    if (currentIndex === -1 || !current) {
      return;
    }

    const samePriorityIndices: number[] = [];
    for (let i = 0; i < questions.length; i += 1) {
      if (questions[i]?.priority === current.priority) {
        samePriorityIndices.push(i);
      }
    }

    const posInGroup = samePriorityIndices.indexOf(currentIndex);
    const targetPos = direction === 'up' ? posInGroup - 1 : posInGroup + 1;
    const swapIndex = samePriorityIndices[targetPos];
    if (swapIndex === undefined) {
      return;
    }

    const reordered = [...questions];
    const swapItem = reordered[swapIndex];
    if (!swapItem) {
      return;
    }
    reordered[currentIndex] = swapItem;
    reordered[swapIndex] = current;
    setQuestionOverrides(reordered);
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink-secondary">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="border-b border-border bg-canvas">
        <div className="mx-auto w-full max-w-[var(--layout-max-width)] px-[var(--layout-gutter)] py-8 sm:py-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-[var(--measure-reading)]">
              <h1 className="page-title">BriefReady</h1>
              <p className="mt-2 text-base font-medium text-ink">
                Separate confirmed facts from assumptions before you commit to a request.
              </p>
              <p className="mt-1.5 text-sm text-ink-muted">
                A quiet review workspace for turning messy emails and chats into evidence-backed
                briefs.
              </p>
            </div>
            <p className="inline-flex shrink-0 items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface-subtle px-3 py-2 text-xs text-ink-secondary sm:max-w-[20rem]">
              <ShieldIcon className="h-3.5 w-3.5 shrink-0 text-ink" />
              <span>Not stored by BriefReady. Sent to Google Gemini for analysis.</span>
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4 font-mono text-xs text-ink-muted">
            <span>01 Paste</span>
            <span>02 Review</span>
            <span>03 Send</span>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[var(--layout-max-width)] space-y-8 px-[var(--layout-gutter)] py-8 sm:py-12"
      >
        <RequestInput
          requestText={requestText}
          audiencePreset={audiencePreset}
          audienceNote={audienceNote}
          isLoading={isLoading}
          validationError={validationError}
          apiError={apiError}
          onRequestChange={(value) => {
            setRequestText(value);
            if (validationError && value.trim().length > 0) {
              setValidationError(null);
            }
          }}
          onAudiencePresetChange={setAudiencePreset}
          onAudienceNoteChange={setAudienceNote}
          onLoadExample={handleLoadExample}
          onSubmit={handleAnalyze}
        />

        {isLoading && <SkeletonLoader />}

        {!isLoading && hasResults && (
          <div ref={resultsRef} className="space-y-8">
            <ResultsWorkbench
              originalRequest={analysedRequest}
              items={items}
              meta={meta}
              filter={filter}
              selectedItemId={selectedItemId}
              focusSignal={focusSignal}
              onFilterChange={setFilter}
              onSelectItem={setSelectedItemId}
              onUpdateItem={handleUpdateItem}
              onAddItem={handleAddItem}
              onDeleteItem={handleDeleteItem}
              onRestoreItem={handleRestoreItem}
            />

            <ReadinessPanel
              phases={readinessPhases}
              onFocusItem={(itemId) => {
                setFilter('all');
                setSelectedItemId(itemId);
                setFocusSignal((count) => count + 1);
              }}
            />

            <BriefAndChecklist
              generatedBrief={generatedBrief}
              briefText={briefText}
              isBriefEdited={isBriefEdited}
              checkedIds={checkedIds}
              onBriefChange={(value) => setManualBriefText(value)}
              onResetBrief={() => setManualBriefText(null)}
              onToggleChecklistItem={handleToggleChecklistItem}
            />

            <QuestionsPanel
              questions={questions}
              audiencePreset={audiencePreset}
              onUpdateQuestion={handleUpdateQuestion}
              onMoveQuestion={handleMoveQuestion}
            />
          </div>
        )}
      </main>

      <footer className="mt-12 border-t border-border bg-canvas">
        <div className="mx-auto w-full max-w-[var(--layout-max-width)] space-y-2 px-[var(--layout-gutter)] py-8 text-xs leading-relaxed text-ink-muted">
          <p className="font-medium text-ink">
            This output is a working draft, not a contract. Review every item and quote before
            sending it to anyone.
          </p>
          <p className="max-w-[var(--measure-reading)]">
            Privacy: When you click Analyse request, your pasted text is sent to the Google Gemini
            API for analysis. BriefReady does not save your text in a database, cookies, or browser
            storage. Do not paste passwords, personal data, or confidential information.
          </p>
        </div>
      </footer>
    </div>
  );
}
