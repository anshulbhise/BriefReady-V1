import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_AUDIENCE_PURPOSE_CHARS, MAX_REQUEST_CHARS } from '../../shared/schemas';
import { EXAMPLE_REQUESTS, type ExampleRequest } from '../data/examples';
import type { AudiencePreset } from '../lib/types';
import { AlertTriangleIcon, ChevronDownIcon } from './Icons';

interface RequestInputProps {
  readonly requestText: string;
  readonly audiencePreset: AudiencePreset;
  readonly audienceNote: string;
  readonly isLoading: boolean;
  readonly validationError: string | null;
  readonly apiError: {
    readonly kind: string;
    readonly message: string;
  } | null;
  readonly onRequestChange: (value: string) => void;
  readonly onAudiencePresetChange: (preset: AudiencePreset) => void;
  readonly onAudienceNoteChange: (value: string) => void;
  readonly onLoadExample: (example: ExampleRequest) => void;
  readonly onSubmit: () => void;
}

const AUDIENCE_CHIPS: readonly {
  readonly id: Exclude<AudiencePreset, null>;
  readonly label: string;
}[] = [
  { id: 'client', label: 'Client' },
  { id: 'teammate', label: 'Teammate' },
  { id: 'manager', label: 'Manager' },
  { id: 'developer', label: 'Developer' },
  { id: 'other', label: 'Other' },
];

export function RequestInput({
  requestText,
  audiencePreset,
  audienceNote,
  isLoading,
  validationError,
  apiError,
  onRequestChange,
  onAudiencePresetChange,
  onAudienceNoteChange,
  onLoadExample,
  onSubmit,
}: RequestInputProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        event.target instanceof Node &&
        !menuContainerRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestText.trim().length === 0) {
      textareaRef.current?.focus();
    }
    onSubmit();
  }

  function handleExamplePick(example: ExampleRequest) {
    onLoadExample(example);
    setMenuOpen(false);
    textareaRef.current?.focus();
  }

  const charCount = requestText.length;
  const nearLimit = charCount >= Math.floor(MAX_REQUEST_CHARS * 0.9);
  const overLimit = charCount > MAX_REQUEST_CHARS;

  return (
    <section aria-labelledby="input-heading" className="section-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow" aria-hidden="true">
            01 / 05
          </p>
          <h2 id="input-heading" className="mt-2 text-xl font-semibold text-ink">
            1. Paste the project request
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            Paste one email, chat thread, or note. Quotes are checked verbatim against this text.
          </p>
        </div>

        <div ref={menuContainerRef} className="relative">
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="btn-secondary"
          >
            <span>Try an example</span>
            <ChevronDownIcon className="h-4 w-4 shrink-0" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Example project requests"
              className="absolute right-0 z-20 mt-2 w-64 rounded-[var(--radius-md)] border border-border-strong bg-surface p-1"
            >
              {EXAMPLE_REQUESTS.map((example) => (
                <button
                  key={example.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleExamplePick(example)}
                  className="flex min-h-[2.5rem] w-full items-center rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-ink transition-colors duration-[var(--duration-fast)] hover:bg-surface-subtle"
                >
                  {example.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleFormSubmit} className="mt-6 space-y-6" noValidate>
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor="request-textarea" className="text-sm font-medium text-ink">
              Original request text
            </label>
            <span
              id="request-char-count"
              className={`font-mono text-xs tabular-nums ${
                overLimit
                  ? 'font-semibold text-missing-text'
                  : nearLimit
                    ? 'font-medium text-unclear-text'
                    : 'text-ink-muted'
              }`}
              aria-live="polite"
            >
              {new Intl.NumberFormat('en-GB').format(charCount)} /{' '}
              {new Intl.NumberFormat('en-GB').format(MAX_REQUEST_CHARS)} characters
            </span>
          </div>
          <textarea
            ref={textareaRef}
            id="request-textarea"
            name="request"
            rows={7}
            maxLength={MAX_REQUEST_CHARS}
            autoComplete="off"
            value={requestText}
            onChange={(event) => onRequestChange(event.target.value)}
            placeholder="Paste the client email or chat message here…"
            aria-describedby={
              validationError ? 'request-char-count request-error' : 'request-char-count'
            }
            aria-invalid={validationError !== null}
            className="field-control mt-2 resize-y px-3.5 py-3 text-[15px] leading-relaxed"
          />
          {validationError && (
            <p
              id="request-error"
              role="alert"
              className="mt-2 flex items-center gap-1.5 text-sm font-medium text-missing-text"
            >
              <AlertTriangleIcon className="h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </p>
          )}
        </div>

        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-medium text-ink">
            Who is this for, and what do you need from them? (Optional)
          </legend>
          <div className="rounded-[var(--radius-lg)] border border-border bg-surface-subtle p-4 sm:p-5">
            <p className="text-xs text-ink-muted">
              Adjusts the tone of suggested questions only. Never adds facts to the brief.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {AUDIENCE_CHIPS.map((chip) => {
                const selected = audiencePreset === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onAudiencePresetChange(selected ? null : chip.id)}
                    className={`chip-btn whitespace-nowrap ${
                      selected
                        ? 'border-primary bg-primary text-primary-ink'
                        : 'border-border-control bg-surface text-ink hover:border-border-strong hover:bg-canvas'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <label htmlFor="audience-note" className="sr-only">
                Short note about what you need from them
              </label>
              <input
                id="audience-note"
                name="audiencePurpose"
                type="text"
                autoComplete="off"
                maxLength={MAX_AUDIENCE_PURPOSE_CHARS}
                value={audienceNote}
                onChange={(event) => onAudienceNoteChange(event.target.value)}
                placeholder="For example: confirm scope and target launch date…"
                className="field-control"
              />
            </div>
          </div>
        </fieldset>

        {apiError && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-[var(--radius-md)] border px-4 py-3 text-sm ${
              apiError.kind === 'rate_limited'
                ? 'border-unclear-border bg-unclear-bg text-unclear-text'
                : 'border-missing-border bg-missing-bg text-missing-text'
            }`}
          >
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold">
                {apiError.kind === 'rate_limited'
                  ? 'Rate limit reached'
                  : 'Could not complete analysis'}
              </p>
              <p className="mt-0.5">{apiError.message}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-xs text-ink-muted">
            Avoid pasting passwords, personal data, or confidential secrets.
          </p>
          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>{isLoading ? 'Analysing…' : 'Analyse request'}</span>
            {!isLoading && (
              <span aria-hidden="true" className="font-mono text-xs leading-none">
                →
              </span>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
