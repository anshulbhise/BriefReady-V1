export function SkeletonLoader() {
  return (
    <section aria-live="polite" aria-busy="true" className="section-card">
      <p className="eyebrow" aria-hidden="true">
        02 / 05
      </p>
      <p className="mt-2 text-base font-semibold text-ink">Analysing request…</p>
      <p className="mt-1 text-sm text-ink-muted">
        Checking explicit facts, flagging vague phrasing, and verifying verbatim quotes.
      </p>

      <div className="mt-6 flex flex-wrap gap-2" aria-hidden="true">
        <div className="skeleton-bar h-10 w-32 rounded-[var(--radius-md)]" />
        <div className="skeleton-bar h-10 w-32 rounded-[var(--radius-md)]" />
        <div className="skeleton-bar h-10 w-32 rounded-[var(--radius-md)]" />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2" aria-hidden="true">
        <div className="space-y-3 rounded-[var(--radius-lg)] border border-border bg-surface-subtle p-5">
          <div className="skeleton-bar h-4 w-1/3 rounded-[var(--radius-sm)]" />
          <div className="skeleton-bar h-3.5 w-full rounded-[var(--radius-sm)]" />
          <div className="skeleton-bar h-3.5 w-11/12 rounded-[var(--radius-sm)]" />
          <div className="skeleton-bar h-3.5 w-4/5 rounded-[var(--radius-sm)]" />
          <div className="skeleton-bar h-3.5 w-2/3 rounded-[var(--radius-sm)]" />
        </div>
        <div className="space-y-3">
          <div className="rounded-[var(--radius-lg)] border border-border p-5">
            <div className="skeleton-bar h-4 w-24 rounded-[var(--radius-sm)]" />
            <div className="skeleton-bar mt-3 h-4 w-3/4 rounded-[var(--radius-sm)]" />
            <div className="skeleton-bar mt-2 h-3.5 w-full rounded-[var(--radius-sm)]" />
          </div>
          <div className="rounded-[var(--radius-lg)] border border-border p-5">
            <div className="skeleton-bar h-4 w-24 rounded-[var(--radius-sm)]" />
            <div className="skeleton-bar mt-3 h-4 w-2/3 rounded-[var(--radius-sm)]" />
            <div className="skeleton-bar mt-2 h-3.5 w-5/6 rounded-[var(--radius-sm)]" />
          </div>
        </div>
      </div>
    </section>
  );
}
