import { Link } from 'react-router-dom'

export function LandingPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="font-mono text-xs tracking-wide text-accent">
        Urban night skies in India
      </p>
      <h1 className="mt-3 max-w-3xl text-4xl font-medium tracking-tight text-ink sm:text-5xl">
        Urban Sky Watch
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
        A community record of the night sky over India’s cities, for the
        public, students, and astronomy enthusiasts. The light-pollution map
        and shared observations are the core of the project. Weather, satellite
        night lights, and sky positions are shown only when they come from a
        named source.
      </p>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link
          to="/map"
          className="inline-flex items-center justify-center rounded-sm bg-accent px-4 py-3 text-sm font-medium text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Light pollution map
        </Link>
        <Link
          to="/community"
          className="inline-flex items-center justify-center rounded-sm border border-line bg-surface px-4 py-3 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Community observations
        </Link>
      </div>
    </section>
  )
}
