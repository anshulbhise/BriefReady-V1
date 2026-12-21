export function SkeletonLoader() {
  return (
    <section
      aria-live="polite"
      aria-busy="true"
      className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
    >
      <p className="text-sm font-medium text-ink">Analysing request…</p>
      <p className="mt-1 text-xs text-ink-muted">
        Checking explicit facts, flagging vague phrasing, and verifying verbatim quotes.
      </p>

      <div className="mt-5 flex flex-wrap gap-2" aria-hidden="true">
        <div className="skeleton-bar h-8 w-28 rounded-[var(--radius-md)]" />
        <div className="skeleton-bar h-8 w-28 rounded-[var(--radius-md)]" />
        <div className="skeleton-bar h-8 w-28 rounded-[var(--radius-md)]" />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2" aria-hidden="true">
        <div className="space-y-3 rounded-[var(--radius-md)] border border-border bg-surface-subtle p-4">
          <div className="skeleton-bar h-4 w-1/3 rounded" />
          <div className="skeleton-bar h-4 w-full rounded" />
          <div className="skeleton-bar h-4 w-11/12 rounded" />
          <div className="skeleton-bar h-4 w-4/5 rounded" />
          <div className="skeleton-bar h-4 w-2/3 rounded" />
        </div>
        <div className="space-y-3">
          <div className="rounded-[var(--radius-md)] border border-border p-4">
            <div className="skeleton-bar h-4 w-24 rounded" />
            <div className="skeleton-bar mt-3 h-4 w-3/4 rounded" />
            <div className="skeleton-bar mt-2 h-3 w-full rounded" />
          </div>
          <div className="rounded-[var(--radius-md)] border border-border p-4">
            <div className="skeleton-bar h-4 w-24 rounded" />
            <div className="skeleton-bar mt-3 h-4 w-2/3 rounded" />
            <div className="skeleton-bar mt-2 h-3 w-5/6 rounded" />
          </div>
        </div>
      </div>
    </section>
  );
}
