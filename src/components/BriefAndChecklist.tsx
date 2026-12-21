import { useEffect, useRef, useState } from 'react';
import { copyTextToClipboard } from '../lib/clipboard';
import type { GeneratedBrief } from '../lib/types';
import { CheckIcon, CopyIcon, ResetIcon } from './Icons';

interface BriefAndChecklistProps {
  readonly generatedBrief: GeneratedBrief;
  readonly briefText: string;
  readonly isBriefEdited: boolean;
  readonly checkedIds: ReadonlySet<string>;
  readonly onBriefChange: (value: string) => void;
  readonly onResetBrief: () => void;
  readonly onToggleChecklistItem: (id: string) => void;
}

export function BriefAndChecklist({
  generatedBrief,
  briefText,
  isBriefEdited,
  checkedIds,
  onBriefChange,
  onResetBrief,
  onToggleChecklistItem,
}: BriefAndChecklistProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyBrief() {
    const ok = await copyTextToClipboard(briefText);
    setCopyState(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 2500);
  }

  return (
    <section
      aria-labelledby="brief-heading"
      className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="brief-heading" className="text-lg font-semibold text-ink">
            4. Editable brief and deliverables checklist
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Built only from Confirmed items. Unclear and Missing items appear under “To be
            confirmed”.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetBrief}
            disabled={!isBriefEdited}
            className="btn-secondary inline-flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ResetIcon className="h-4 w-4 shrink-0" />
            <span>Reset to generated</span>
          </button>

          <button
            type="button"
            onClick={handleCopyBrief}
            className="btn-primary inline-flex items-center gap-1.5"
          >
            {copyState === 'copied' ? (
              <CheckIcon className="h-4 w-4 shrink-0" />
            ) : (
              <CopyIcon className="h-4 w-4 shrink-0" />
            )}
            <span>{copyState === 'copied' ? 'Copied' : 'Copy brief'}</span>
          </button>
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {copyState === 'copied'
          ? 'Brief copied to clipboard.'
          : copyState === 'failed'
            ? 'Could not copy automatically. Select the brief text and copy manually.'
            : ''}
      </span>

      {copyState === 'failed' && (
        <p role="alert" className="mt-3 text-sm font-medium text-missing-text">
          Could not copy automatically. Select the brief text below and copy manually.
        </p>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-3 lg:items-start">
        <div className="lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor="brief-textarea" className="text-sm font-medium text-ink">
              Draft brief
            </label>
            {isBriefEdited && (
              <span className="text-xs font-medium text-accent-text">Edited manually</span>
            )}
          </div>
          <textarea
            id="brief-textarea"
            rows={16}
            value={briefText}
            onChange={(event) => onBriefChange(event.target.value)}
            className="mt-2 block w-full resize-y rounded-[var(--radius-md)] border border-border-strong bg-surface px-3.5 py-3 font-mono text-xs leading-relaxed text-ink sm:text-sm"
          />
        </div>

        <div className="space-y-4">
          <div className="rounded-[var(--radius-md)] border border-border bg-surface-subtle p-4">
            <h3 className="text-sm font-semibold text-ink">Deliverables checklist</h3>
            {generatedBrief.checklist.length === 0 ? (
              <p className="mt-2 text-xs text-ink-muted">
                No deliverables or features identified yet. Mark items as Deliverable or Feature to
                populate this checklist.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {generatedBrief.checklist.map((entry) => {
                  const checked = checkedIds.has(entry.id);
                  return (
                    <li key={entry.id}>
                      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleChecklistItem(entry.id)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
                        />
                        <span
                          className={`min-w-0 break-words text-xs sm:text-sm ${
                            checked ? 'line-through text-ink-muted' : ''
                          }`}
                        >
                          {entry.text}
                          {entry.status === 'tbc' && (
                            <span className="ml-1.5 inline-block rounded-[var(--radius-sm)] border border-unclear-border bg-unclear-bg px-1.5 py-0.5 text-[11px] font-medium text-unclear-text">
                              TBC
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
            <h3 className="text-sm font-semibold text-ink">
              To be confirmed ({generatedBrief.toBeConfirmed.length})
            </h3>
            {generatedBrief.toBeConfirmed.length === 0 ? (
              <p className="mt-2 text-xs text-ink-muted">
                Every review item is currently marked Confirmed.
              </p>
            ) : (
              <ul className="mt-2 space-y-1 text-xs text-ink-secondary">
                {generatedBrief.toBeConfirmed.map((item) => (
                  <li key={item.id} className="break-words">
                    • {item.title} ({item.label === 'unclear' ? 'Unclear' : 'Missing'})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
