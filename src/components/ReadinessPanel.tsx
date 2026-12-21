import type { PhaseReadiness } from '../lib/types';
import { AlertTriangleIcon, CheckCircleIcon } from './Icons';

interface ReadinessPanelProps {
  readonly phases: readonly PhaseReadiness[];
  readonly onFocusItem: (itemId: string) => void;
}

export function ReadinessPanel({ phases, onFocusItem }: ReadinessPanelProps) {
  return (
    <section
      aria-labelledby="readiness-heading"
      className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id="readiness-heading" className="text-lg font-semibold text-ink">
        3. Phase readiness
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Updates live as you edit items. A phase stays Blocked while any mapped item is Unclear or
        Missing.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {phases.map((phase) => {
          const isReady = phase.status === 'ready';
          return (
            <div
              key={phase.id}
              className={`flex min-w-0 flex-col rounded-[var(--radius-md)] border p-3.5 ${
                isReady
                  ? 'border-confirmed-border bg-confirmed-bg/40'
                  : 'border-missing-border bg-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">{phase.name}</h3>
              </div>

              <div className="mt-2">
                <span
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border px-2 py-0.5 text-xs font-semibold ${
                    isReady
                      ? 'border-confirmed-border bg-confirmed-bg text-confirmed-text'
                      : 'border-missing-border bg-missing-bg text-missing-text'
                  }`}
                >
                  {isReady ? (
                    <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{isReady ? 'Ready' : 'Blocked'}</span>
                </span>
              </div>

              {isReady ? (
                <p className="mt-2.5 text-xs text-ink-muted">No open blockers mapped.</p>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {phase.blockers.map((blocker) => (
                    <li key={blocker.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onFocusItem(blocker.id)}
                        className="w-full rounded-[var(--radius-sm)] px-1.5 py-1 text-left text-xs text-ink-secondary underline-offset-2 hover:bg-surface-subtle hover:text-ink hover:underline break-words"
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
