export function ModulePlaceholder({ title, description }) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="inline-flex rounded-sm border border-line bg-surface-2 px-2 py-1 font-mono text-xs tracking-wide text-muted">
        Not built yet
      </p>
      <h1 className="mt-4 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
        {title}
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
        {description}
      </p>
    </section>
  )
}
