import { useEffect, useMemo, useRef, useState } from 'react';
import { copyTextToClipboard } from '../lib/clipboard';
import { formatQuestionsText, selectVisibleQuestions } from '../lib/questions';
import type { AudiencePreset, QuestionItem, QuestionPriority } from '../lib/types';
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, CopyIcon } from './Icons';

interface QuestionsPanelProps {
  readonly questions: readonly QuestionItem[];
  readonly audiencePreset: AudiencePreset;
  readonly onUpdateQuestion: (id: string, text: string) => void;
  readonly onMoveQuestion: (id: string, direction: 'up' | 'down') => void;
}

const PRIORITY_GROUPS: readonly {
  readonly priority: QuestionPriority;
  readonly title: string;
  readonly description: string;
}[] = [
  {
    priority: 'blocker',
    title: 'Blocker',
    description: 'Clarify before starting work or committing to scope and dates.',
  },
  {
    priority: 'important',
    title: 'Important',
    description: 'Confirm early to prevent rework during build and review.',
  },
  {
    priority: 'nice_to_have',
    title: 'Nice to have',
    description: 'Useful details for smoother handoff and post-launch care.',
  },
];

const TONE_LABEL: Readonly<Record<string, string>> = {
  client: 'Client tone',
  teammate: 'Teammate tone',
  manager: 'Manager tone',
  neutral: 'Neutral tone',
};

export function QuestionsPanel({
  questions,
  audiencePreset,
  onUpdateQuestion,
  onMoveQuestion,
}: QuestionsPanelProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [showAll, setShowAll] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const visibleQuestions = useMemo(
    () => selectVisibleQuestions(questions, showAll),
    [questions, showAll],
  );

  const hasOverflow = useMemo(
    () => selectVisibleQuestions(questions, false).length < questions.length,
    [questions],
  );
  const copyCount = visibleQuestions.length;
  const copyLabel =
    copyState === 'copied'
      ? 'Copied'
      : `Copy ${copyCount} ${copyCount === 1 ? 'question' : 'questions'}`;

  const activeToneKey =
    audiencePreset === 'client' || audiencePreset === 'teammate' || audiencePreset === 'manager'
      ? audiencePreset
      : 'neutral';

  async function handleCopyQuestions() {
    const formatted = formatQuestionsText(visibleQuestions);
    const ok = await copyTextToClipboard(formatted);
    setCopyState(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 2500);
  }

  return (
    <section
      aria-labelledby="questions-heading"
      className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="questions-heading" className="text-lg font-semibold text-ink">
            5. Prioritised questions
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Generated from Missing and Unclear items ({TONE_LABEL[activeToneKey]}). Edit wording or
            reorder within each group.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyQuestions}
          disabled={copyCount === 0}
          className="btn-primary inline-flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {copyState === 'copied' ? (
            <CheckIcon className="h-4 w-4 shrink-0" />
          ) : (
            <CopyIcon className="h-4 w-4 shrink-0" />
          )}
          <span>{copyLabel}</span>
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {copyState === 'copied'
          ? `${copyCount} ${copyCount === 1 ? 'question' : 'questions'} copied to clipboard.`
          : copyState === 'failed'
            ? 'Could not copy automatically. Copy the questions manually.'
            : ''}
      </span>

      {copyState === 'failed' && (
        <p role="alert" className="mt-3 text-sm font-medium text-missing-text">
          Could not copy automatically. Select the questions below and copy manually.
        </p>
      )}

      {questions.length === 0 ? (
        <p className="mt-4 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-surface-subtle p-5 text-sm text-ink-muted">
          No open questions — all current items are marked Confirmed.
        </p>
      ) : (
        <div className="mt-5 space-y-6">
          {PRIORITY_GROUPS.map((group) => {
            const totalInGroup = questions.filter((q) => q.priority === group.priority).length;
            const groupItems = visibleQuestions.filter((q) => q.priority === group.priority);
            if (groupItems.length === 0) {
              return null;
            }
            const countLabel =
              groupItems.length < totalInGroup
                ? `${groupItems.length} of ${totalInGroup}`
                : String(totalInGroup);

            return (
              <div key={group.priority}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
                  <h3 className="text-sm font-semibold text-ink">
                    {group.title} ({countLabel})
                  </h3>
                  <p className="text-xs text-ink-muted">{group.description}</p>
                </div>

                <ul className="mt-3 space-y-2.5">
                  {groupItems.map((question, idx) => (
                    <li
                      key={question.id}
                      className="flex items-start gap-2 rounded-[var(--radius-md)] border border-border bg-surface-subtle p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <label htmlFor={`question-${question.id}`} className="sr-only">
                          {group.title} question {idx + 1}
                        </label>
                        <textarea
                          id={`question-${question.id}`}
                          rows={2}
                          value={question.text}
                          onChange={(event) => onUpdateQuestion(question.id, event.target.value)}
                          className="block w-full resize-y rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink"
                        />
                      </div>

                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => onMoveQuestion(question.id, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move question ${idx + 1} up in ${group.title}`}
                          className="icon-btn disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowUpIcon className="h-4 w-4 shrink-0" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveQuestion(question.id, 'down')}
                          disabled={idx === groupItems.length - 1}
                          aria-label={`Move question ${idx + 1} down in ${group.title}`}
                          className="icon-btn disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowDownIcon className="h-4 w-4 shrink-0" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          {hasOverflow && (
            <div className="pt-1">
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((prev) => !prev)}
                className="btn-secondary"
              >
                {showAll ? 'Show fewer questions' : `Show all ${questions.length} questions`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
