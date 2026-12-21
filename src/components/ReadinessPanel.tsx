import type { PhaseReadiness } from '../lib/types';
import { AlertTriangleIcon, CheckCircleIcon, HelpCircleIcon } from './Icons';

interface ReadinessPanelProps {
  readonly phases: readonly PhaseReadiness[];
  readonly onFocusItem: (itemId: string) => void;
}

export function ReadinessPanel({ phases, onFocusItem }: ReadinessPanelProps) {
  return (
    <section aria-labelledby="readiness-heading" className="section-card">
      <p className="eyebrow" aria-hidden="true">
        03 / 05
      </p>
      <h2 id="readiness-heading" className="mt-2 text-xl font-semibold text-ink">
        3. Phase readiness
      </h2>
      <p className="mt-1.5 text-sm text-ink-muted">
        Updates live as you edit items. A phase stays Blocked while any mapped item is Unclear or
        Missing, and shows Not assessed when the AI check was unavailable.
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {phases.map((phase) => {
          const isReady = phase.status === 'ready';
          const isNotAssessed = phase.status === 'not_assessed';
          return (
            <div
              key={phase.id}
              className={`flex min-w-0 flex-col rounded-[var(--radius-lg)] border p-4 ${
                isReady
                  ? 'border-confirmed-border bg-surface'
                  : isNotAssessed
                    ? 'border-neutral-border bg-surface-subtle'
                    : 'border-missing-border bg-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">{phase.name}</h3>
              </div>

              <div className="mt-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${
                    isReady
                      ? 'border-confirmed-border bg-confirmed-bg text-confirmed-text'
                      : isNotAssessed
                        ? 'border-neutral-border bg-neutral-bg text-neutral-text'
                        : 'border-missing-border bg-missing-bg text-missing-text'
                  }`}
                >
                  {isReady ? (
                    <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />
                  ) : isNotAssessed ? (
                    <HelpCircleIcon className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{isReady ? 'Ready' : isNotAssessed ? 'Not assessed' : 'Blocked'}</span>
                </span>
              </div>

              {isReady ? (
                <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                  No open blockers mapped.
                </p>
              ) : isNotAssessed ? (
                <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                  AI check unavailable: missing decisions unknown
                </p>
              ) : (
                <ul className="mt-3 space-y-1">
                  {phase.blockers.map((blocker) => (
                    <li key={blocker.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onFocusItem(blocker.id)}
                        className="flex min-h-[2.5rem] w-full items-center rounded-[var(--radius-sm)] px-1.5 py-1.5 text-left text-xs leading-snug text-ink-secondary underline-offset-2 transition-colors duration-[var(--duration-fast)] hover:bg-surface-subtle hover:text-ink hover:underline break-words"
                      >
                        {blocker.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
