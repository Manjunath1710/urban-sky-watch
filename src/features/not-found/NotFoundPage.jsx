import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="font-mono text-xs tracking-wide text-muted">404</p>
      <h1 className="mt-3 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
        This page is not part of Urban Sky Watch
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
        The address does not match a section of the site.
      </p>
      <Link
        to="/"
        className="mt-8 inline-flex items-center justify-center rounded-sm border border-line bg-surface px-4 py-3 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Back to home
      </Link>
    </section>
  )
}
