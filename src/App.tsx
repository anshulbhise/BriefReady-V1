export function App() {
  return (
    <div className="min-h-dvh bg-canvas text-ink-secondary">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-[var(--layout-max-width)] items-center justify-between px-[var(--layout-gutter)] py-4">
          <span className="text-lg font-semibold tracking-tight text-ink">BriefReady</span>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[var(--layout-max-width)] px-[var(--layout-gutter)] py-10"
      >
        <section className="max-w-[var(--measure-reading)] rounded-[var(--radius-lg)] border border-border bg-surface p-6">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Project Foundation Ready
          </h1>
          <p className="mt-3 text-base text-ink-secondary">
            BriefReady design tokens, security baseline, and tooling are configured. Analysis logic
            and main screens are intentionally not built in this step.
          </p>
        </section>
      </main>
    </div>
  );
}
