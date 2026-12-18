import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCurrentWeather } from '../../lib/weather/openMeteo.js'

const ASTRONOMY_LOCATIONS = [
  { id: 'bengaluru', name: 'Bengaluru (Karnataka)', lat: 12.9716, lng: 77.5946, urbanBortle: 7, notes: 'Heavy urban light dome, IIA and Raman Research Institute base' },
  { id: 'mumbai', name: 'Mumbai (Maharashtra)', lat: 19.076, lng: 72.8777, urbanBortle: 8, notes: 'Dense coastal urban glare, high humidity' },
  { id: 'delhi', name: 'Delhi / NCR', lat: 28.6139, lng: 77.209, urbanBortle: 9, notes: 'Inner-city light dome with seasonal atmospheric haze' },
  { id: 'pune', name: 'Pune (Maharashtra)', lat: 18.5204, lng: 73.8567, urbanBortle: 6, notes: 'IUCAA and NCRA-TIFR research hub, suburban light levels' },
  { id: 'hyderabad', name: 'Hyderabad (Telangana)', lat: 17.385, lng: 78.4867, urbanBortle: 7, notes: 'Urban sky with prominent city-center sky glow' },
  { id: 'chennai', name: 'Chennai (Tamil Nadu)', lat: 13.0827, lng: 80.2707, urbanBortle: 7, notes: 'Coastal humidity and urban light pollution' },
  { id: 'kolkata', name: 'Kolkata (West Bengal)', lat: 22.5726, lng: 88.3639, urbanBortle: 8, notes: 'Dense metropolitan lighting' },
  { id: 'jaipur', name: 'Jaipur (Rajasthan)', lat: 26.9124, lng: 75.7873, urbanBortle: 6, notes: 'Dry climate, moderate suburban light dome' },
  { id: 'kodaikanal', name: 'Kodaikanal Solar Observatory (Tamil Nadu)', lat: 10.2381, lng: 77.4892, urbanBortle: 3, notes: 'High altitude mountain site (2,343m), historical observatory' },
  { id: 'nainital', name: 'Nainital / ARIES (Uttarakhand)', lat: 29.3919, lng: 79.4542, urbanBortle: 3, notes: 'Himalayan foothills observatory site (1,951m), Devasthal telescope' },
  { id: 'hanle', name: 'Hanle / Ladakh (Dark Sky Reserve)', lat: 32.7794, lng: 78.9642, urbanBortle: 1, notes: 'Indian Astronomical Observatory (4,500m), pristine Class 1 dark sky' },
]

export function SkyPage() {
  const [selectedLocationId, setSelectedLocationId] = useState('bengaluru')
  const [weather, setWeather] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const activeLocation =
    ASTRONOMY_LOCATIONS.find((loc) => loc.id === selectedLocationId) || ASTRONOMY_LOCATIONS[0]

  useEffect(() => {
    let active = true

    fetchCurrentWeather(activeLocation.lat, activeLocation.lng)
      .then((data) => {
        if (active) {
          setWeather(data)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Unable to retrieve meteorological data.')
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [activeLocation])

  function handleSelectLocation(id) {
    if (id === selectedLocationId) return
    setSelectedLocationId(id)
    setLoading(true)
    setError('')
  }

  function handleRefresh() {
    setLoading(true)
    setError('')
    fetchCurrentWeather(activeLocation.lat, activeLocation.lng, { bypassCache: true })
      .then((data) => {
        setWeather(data)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs tracking-wide text-accent uppercase">
            Atmospheric & Celestial Monitoring
          </p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            Tonight&apos;s Sky
          </h1>
          <p className="mt-1 text-sm text-muted">
            Live atmospheric metrics and sky quality conditions for major observation sites across India.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={handleRefresh}
            className="rounded-sm border border-line bg-surface px-3 py-2 text-xs font-medium text-muted hover:text-ink disabled:opacity-60"
          >
            {loading ? 'Fetching...' : '↻ Refresh Atmospheric Data'}
          </button>
          <Link
            to="/observe"
            className="inline-flex items-center justify-center rounded-sm bg-accent px-4 py-2 text-xs font-medium text-bg hover:bg-accent/90"
          >
            + Submit Sky Record
          </Link>
        </div>
      </div>

      {/* Location Selector */}
      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-line pb-4">
        <span className="font-mono text-xs text-muted uppercase mr-1">Observing Site:</span>
        {ASTRONOMY_LOCATIONS.map((loc) => (
          <button
            key={loc.id}
            type="button"
            onClick={() => handleSelectLocation(loc.id)}
            className={`rounded-sm px-3 py-1 font-mono text-xs transition-colors ${
              selectedLocationId === loc.id
                ? 'bg-accent text-bg font-semibold'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            {loc.name.split(' (')[0]}
          </button>
        ))}
      </div>

      {/* Atmospheric Alert / Notice */}
      {error && (
        <div
          role="alert"
          className="mt-6 rounded-sm border border-red-500/40 bg-red-950/20 p-4 text-xs text-red-200"
        >
          <p className="font-mono font-semibold text-red-400">Weather API Error</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {/* Main Meteorological Breakdown */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Atmospheric Data Cards */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-sm border border-line bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-4">
              <div>
                <span className="font-mono text-xs text-accent uppercase font-semibold">
                  Location Profile
                </span>
                <h2 className="mt-1 text-2xl font-medium text-ink">{activeLocation.name}</h2>
                <p className="font-mono text-xs text-muted mt-0.5">
                  Coordinates: {activeLocation.lat.toFixed(4)}°N, {activeLocation.lng.toFixed(4)}°E • Expected Bortle: Class {activeLocation.urbanBortle}
                </p>
              </div>
              <span className="rounded-sm border border-line bg-surface-2 px-2.5 py-1 font-mono text-xs text-muted">
                {activeLocation.notes}
              </span>
            </div>

            {loading ? (
              <div className="py-12 text-center font-mono text-xs text-muted uppercase tracking-wider">
                Querying live atmospheric data from Open-Meteo...
              </div>
            ) : weather ? (
              <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-sm border border-line bg-bg p-4">
                  <p className="font-mono text-xs text-muted uppercase">Cloud Cover</p>
                  <p className="mt-1 font-mono text-3xl font-semibold text-ink">
                    {weather.cloudCover !== null ? `${weather.cloudCover}%` : 'N/A'}
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    {weather.cloudCover === null
                      ? 'Unavailable'
                      : weather.cloudCover <= 15
                      ? 'Clear conditions'
                      : weather.cloudCover <= 50
                      ? 'Partially cloudy'
                      : 'Overcast / obstructed'}
                  </p>
                </div>

                <div className="rounded-sm border border-line bg-bg p-4">
                  <p className="font-mono text-xs text-muted uppercase">Temperature</p>
                  <p className="mt-1 font-mono text-3xl font-semibold text-ink">
                    {weather.temperature !== null ? `${weather.temperature}°C` : 'N/A'}
                  </p>
                  <p className="mt-1 text-[11px] text-muted">Surface ambient temp (2m)</p>
                </div>

                <div className="rounded-sm border border-line bg-bg p-4">
                  <p className="font-mono text-xs text-muted uppercase">Relative Humidity</p>
                  <p className="mt-1 font-mono text-3xl font-semibold text-ink">
                    {weather.humidity !== null ? `${weather.humidity}%` : 'N/A'}
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    {weather.humidity === null
                      ? 'Unavailable'
                      : weather.humidity > 80
                      ? 'Dew point caution'
                      : 'Moderate dew risk'}
                  </p>
                </div>

                <div className="rounded-sm border border-line bg-bg p-4">
                  <p className="font-mono text-xs text-muted uppercase">Wind Speed</p>
                  <p className="mt-1 font-mono text-3xl font-semibold text-ink">
                    {weather.windSpeed !== null ? `${weather.windSpeed} km/h` : 'N/A'}
                  </p>
                  <p className="mt-1 text-[11px] text-muted">Surface gusts at 10m</p>
                </div>
              </div>
            ) : null}

            {weather && (
              <div className="mt-6 border-t border-line/40 pt-4 flex flex-wrap items-center justify-between text-[11px] text-muted">
                <span>Data Source: <strong className="text-ink font-mono font-normal">{weather.source}</strong></span>
                <span className="font-mono">
                  Sampled at: {new Date(weather.retrievedAt).toLocaleTimeString()}
                </span>
              </div>
            )}
          </div>

          {/* Scientific Observing Context & Caution Box */}
          <div className="rounded-sm border border-amber-500/30 bg-amber-950/10 p-6 space-y-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <h3 className="font-mono text-xs uppercase tracking-wider text-amber-300 font-semibold">
                Scientific Observation Caveat
              </h3>
            </div>
            <p className="text-xs text-amber-200/90 leading-relaxed">
              <strong>Weather conditions are only one factor affecting night sky visibility.</strong> A low cloud-cover percentage (e.g. 0% clouds) does not guarantee good astronomical viewing or dark sky access.
            </p>
            <p className="text-xs text-amber-200/80 leading-relaxed">
              Actual sky darkness and celestial visibility in India are heavily influenced by the <strong>Bortle urban light dome</strong>, artificial ground illumination, suspended atmospheric aerosols (PM2.5/PM10), lunar phase and altitude, and atmospheric turbulence (astronomical seeing). Observers should always cross-reference meteorological satellite readings with empirical Sky Quality Meter (SQM) or visual magnitude observations.
            </p>
          </div>
        </div>

        {/* Right Sidebar: Quick Observation Summary & Guidelines */}
        <div className="space-y-6">
          <div className="rounded-sm border border-line bg-surface p-6 space-y-4">
            <h3 className="font-mono text-xs uppercase text-muted tracking-wider">
              Site Astronomy Guide
            </h3>

            <div className="space-y-3 text-xs text-muted">
              <div className="border-b border-line/40 pb-2">
                <span className="text-ink font-medium block">Naked-Eye Limiting Mag (NELM)</span>
                <span>Class 8-9 city centers typically cap limiting magnitude at ~4.0 (only bright stars like Sirius, Vega, Betelgeuse).</span>
              </div>
              <div className="border-b border-line/40 pb-2">
                <span className="text-ink font-medium block">Milky Way Visibility</span>
                <span>Requires Bortle Class 4 or lower (rural sites like Hanle or mountain observatories like Kodaikanal).</span>
              </div>
              <div className="border-b border-line/40 pb-2">
                <span className="text-ink font-medium block">Dew & Optics Care</span>
                <span>Relative humidity above 75% often leads to telescope corrector plate and objective condensation without dew heaters.</span>
              </div>
            </div>

            <div className="pt-2">
              <Link
                to="/map"
                className="w-full inline-flex items-center justify-center rounded-sm border border-line bg-surface-2 py-2 text-xs font-medium text-ink hover:bg-surface-2/80"
              >
                Inspect India Light Pollution Map →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
