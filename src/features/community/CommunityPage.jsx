import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getBortleBadgeClasses } from '../../lib/bortle.js'
import { subscribeToApprovedObservations } from '../../lib/firestore/index.js'

export function CommunityPage() {
  const [observations, setObservations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedCity, setSelectedCity] = useState('all')

  useEffect(() => {
    const unsubscribe = subscribeToApprovedObservations(
      (data) => {
        setObservations(data)
        setError('')
        setLoading(false)
      },
      (err) => {
        console.error('Failed to sync approved community observations:', err)
        setError(
          err?.message ||
            'Unable to connect to the community observations feed. Please check your connection and try again.',
        )
        setLoading(false)
      },
      { limitCount: 100 },
    )

    return () => {
      unsubscribe()
    }
  }, [])

  const cities = Array.from(new Set(observations.map((o) => o.city).filter(Boolean)))

  const filteredObservations = observations.filter((obs) => {
    if (selectedCity === 'all') return true
    return obs.city === selectedCity
  })

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs tracking-wide text-accent uppercase">
            Community Observations
          </p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            Night Sky Records Across India
          </h1>
          <p className="mt-1 text-sm text-muted">
            Verified, approved urban night sky observations submitted by astronomy enthusiasts and students.
          </p>
        </div>
        <Link
          to="/observe"
          className="inline-flex items-center justify-center rounded-sm bg-accent px-4 py-2.5 text-sm font-medium text-bg hover:bg-accent/90"
        >
          + Submit Observation
        </Link>
      </div>

      {/* City Filters */}
      {cities.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted uppercase mr-1">Filter City:</span>
          <button
            type="button"
            onClick={() => setSelectedCity('all')}
            className={`rounded-sm px-3 py-1 font-mono text-xs ${
              selectedCity === 'all'
                ? 'bg-accent text-bg font-semibold'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            All Cities ({observations.length})
          </button>
          {cities.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => setSelectedCity(city)}
              className={`rounded-sm px-3 py-1 font-mono text-xs ${
                selectedCity === city
                  ? 'bg-accent text-bg font-semibold'
                  : 'border border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              {city}
            </button>
          ))}
        </div>
      )}

      {/* Records Grid */}
      <div className="mt-8">
        {loading ? (
          <div className="rounded-sm border border-line bg-surface p-12 text-center">
            <p className="font-mono text-xs tracking-wider text-muted uppercase">
              Loading community sky records...
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-sm border border-red-500/40 bg-red-950/20 p-6 text-sm text-red-200"
          >
            <p className="font-mono text-xs font-semibold text-red-400 uppercase">
              Community Feed Error
            </p>
            <p className="mt-1">{error}</p>
          </div>
        ) : filteredObservations.length === 0 ? (
          <div className="rounded-sm border border-line bg-surface p-12 text-center">
            <p className="inline-flex rounded-sm border border-line bg-surface-2 px-2 py-1 font-mono text-xs tracking-wide text-muted">
              Community Registry Empty
            </p>
            <h2 className="mt-3 text-xl font-medium text-ink">
              No Approved Sky Observations Yet
            </h2>
            <p className="mt-2 text-sm text-muted max-w-lg mx-auto">
              Observations submitted by the community will be published here once approved by our moderation team.
            </p>
            <Link
              to="/observe"
              className="mt-6 inline-flex items-center justify-center rounded-sm border border-line bg-surface-2 px-4 py-2 text-sm font-medium text-ink hover:bg-surface-2/80"
            >
              Submit the First Observation
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredObservations.map((obs) => (
              <div
                key={obs.id}
                className="flex flex-col justify-between rounded-sm border border-line bg-surface p-5 transition-colors hover:border-line/80"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-line/60 pb-3">
                    <span className="font-mono text-xs font-semibold text-accent">
                      {obs.place || obs.city}
                      {obs.state ? `, ${obs.state}` : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {obs.sqm !== null && obs.sqm !== undefined && (
                        <span className="rounded-sm border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                          {obs.sqm} mag/arcsec²
                        </span>
                      )}
                      {obs.bortleScale && (
                        <span
                          className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] font-semibold ${getBortleBadgeClasses(obs.bortleScale)}`}
                        >
                          Bortle {obs.bortleScale}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-3 text-base font-medium text-ink">{obs.title}</h3>

                  {obs.location?.placeName && (
                    <p className="mt-1 font-mono text-xs text-muted">Site: {obs.location.placeName}</p>
                  )}

                  {(obs.cloudCover || obs.limitingMagnitude !== null && obs.limitingMagnitude !== undefined || obs.equipment) && (
                    <div className="mt-2 flex flex-wrap gap-2 font-mono text-[10px] text-muted">
                      {obs.cloudCover && (
                        <span className="rounded-xs border border-line/60 bg-bg px-1.5 py-0.5">
                          Sky: {obs.cloudCover}
                        </span>
                      )}
                      {obs.limitingMagnitude !== null && obs.limitingMagnitude !== undefined && (
                        <span className="rounded-xs border border-line/60 bg-bg px-1.5 py-0.5">
                          NELM: {obs.limitingMagnitude}
                        </span>
                      )}
                      {obs.equipment && (
                        <span className="rounded-xs border border-line/60 bg-bg px-1.5 py-0.5">
                          {obs.equipment}
                        </span>
                      )}
                    </div>
                  )}

                  {obs.notes && (
                    <p className="mt-2.5 text-xs text-muted line-clamp-3">{obs.notes}</p>
                  )}
                </div>

                <div className="mt-5 border-t border-line/40 pt-3 text-[11px] text-muted flex items-center justify-between">
                  <span>Observer: {obs.authorName}</span>
                  <span className="font-mono">
                    {obs.observedAt ? new Date(obs.observedAt).toLocaleDateString() : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
