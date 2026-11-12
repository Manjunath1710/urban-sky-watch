import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'

function MapResizeController() {
  const map = useMap()
  useEffect(() => {
    map.invalidateSize()
    const handleResize = () => {
      map.invalidateSize()
    }
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [map])
  return null
}
import { subscribeToApprovedObservations } from '../../lib/firestore/index.js'
import {
  CITY_COORDINATES,
  fetchCurrentWeather,
  resolveLocationCoordinates,
} from '../../lib/weather/openMeteo.js'

function getBortleColor(bortle) {
  if (!bortle) return '#93a0b4'
  if (bortle <= 2) return '#38bdf8' // Deep dark blue / cyan
  if (bortle <= 4) return '#34d399' // Rural / green
  if (bortle <= 6) return '#fbbf24' // Suburban / yellow
  if (bortle <= 7) return '#f97316' // Orange
  return '#ef4444' // Heavy city glow / red
}

function createBortleDivIcon(bortle, isSelected) {
  const color = getBortleColor(bortle)
  const size = isSelected ? 20 : 14
  const html = `
    <div style="position: relative; width: ${size}px; height: ${size}px; display: flex; align-items: center; justify-content: center;">
      ${
        isSelected
          ? `<span style="position: absolute; width: ${size + 14}px; height: ${size + 14}px; border-radius: 9999px; border: 2px solid ${color}; opacity: 0.75;"></span>`
          : ''
      }
      <span style="width: ${size}px; height: ${size}px; border-radius: 9999px; background-color: ${color}; border: 2px solid #070c16; box-shadow: 0 0 6px ${color};"></span>
    </div>
  `
  return L.divIcon({
    className: 'bortle-marker-pin',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  })
}

export function MapPage() {
  const [observations, setObservations] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedBortle, setSelectedBortle] = useState('all')
  const [selectedCity, setSelectedCity] = useState('all')
  const [activeSite, setActiveSite] = useState(null)

  // Multi-layer control state
  const [mapEngine, setMapEngine] = useState('leaflet') // 'leaflet' | 'svg'
  const [baseMapProvider, setBaseMapProvider] = useState('carto_dark') // 'carto_dark' | 'osm_standard'
  const [showViirsLayer, setShowViirsLayer] = useState(true)
  const [viirsOpacity, setViirsOpacity] = useState(0.7)
  const [showObservationsLayer, setShowObservationsLayer] = useState(true)

  // Selected site atmospheric weather state (Part 2A)
  const [siteWeather, setSiteWeather] = useState(null)
  const [siteWeatherLoading, setSiteWeatherLoading] = useState(false)
  const [siteWeatherError, setSiteWeatherError] = useState('')

  // 1. Subscribe to approved observations in real-time
  useEffect(() => {
    const unsubscribe = subscribeToApprovedObservations(
      (docs) => {
        setObservations(docs)
        setActiveSite((prev) => (prev ? docs.find((d) => d.id === prev.id) || null : null))
        setLoading(false)
      },
      (err) => {
        console.error('Error in real-time observation sites subscription:', err)
        setLoading(false)
      },
      { limitCount: 200 },
    )

    return () => {
      unsubscribe()
    }
  }, [])

  function handleSelectSite(site) {
    setActiveSite(site)
    if (site) {
      const coords = resolveLocationCoordinates(site.location, site.city, site.place)
      if (coords) {
        setSiteWeather(null)
        setSiteWeatherLoading(true)
        setSiteWeatherError('')
      } else {
        setSiteWeather(null)
        setSiteWeatherLoading(false)
        setSiteWeatherError('Geographical coordinates unavailable for atmospheric query.')
      }
    } else {
      setSiteWeather(null)
      setSiteWeatherLoading(false)
      setSiteWeatherError('')
    }
  }

  // 2. Fetch live Open-Meteo weather when a site is inspected
  useEffect(() => {
    if (!activeSite) {
      return
    }

    const coords = resolveLocationCoordinates(
      activeSite.location,
      activeSite.city,
      activeSite.place,
    )
    if (!coords) {
      return
    }

    let active = true

    fetchCurrentWeather(coords.lat, coords.lng)
      .then((data) => {
        if (active) {
          setSiteWeather(data)
          setSiteWeatherLoading(false)
        }
      })
      .catch((err) => {
        if (active) {
          setSiteWeatherError(err.message || 'Atmospheric metrics unavailable.')
          setSiteWeatherLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [activeSite])

  // Derive geographical coordinates for observations
  const mappableSites = useMemo(() => {
    return observations.map((obs) => {
      let lat = obs.location?.latitude ? Number(obs.location.latitude) : null
      let lng = obs.location?.longitude ? Number(obs.location.longitude) : null

      if (!lat || !lng) {
        const cityKey = (obs.city || obs.place || '').toLowerCase().trim()
        const fallback = CITY_COORDINATES[cityKey]
        if (fallback) {
          lat = fallback.lat
          lng = fallback.lng
        }
      }

      // SVG Projection (for fallback mode)
      let svgX = null
      let svgY = null
      if (lat && lng) {
        svgX = ((lng - 68) / (97 - 68)) * 600
        svgY = ((37 - lat) / (37 - 8)) * 650
      }

      return {
        ...obs,
        lat,
        lng,
        svgX,
        svgY,
        hasCoordinates: lat !== null && lng !== null,
      }
    })
  }, [observations])

  const uniqueCities = useMemo(() => {
    return Array.from(new Set(observations.map((o) => o.city).filter(Boolean)))
  }, [observations])

  const filteredSites = useMemo(() => {
    return mappableSites.filter((site) => {
      if (selectedBortle !== 'all' && site.bortleScale !== Number(selectedBortle)) {
        return false
      }
      if (selectedCity !== 'all' && site.city !== selectedCity) {
        return false
      }
      return true
    })
  }, [mappableSites, selectedBortle, selectedCity])

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tracking-wide text-accent uppercase">
              Geographic Monitoring Network
            </span>
            <span className="rounded-xs border border-emerald-500/40 bg-emerald-950/30 px-1.5 py-0.2 font-mono text-[10px] text-emerald-300">
              ● Live Multi-Layer
            </span>
          </div>
          <h1 className="mt-1 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            India Light Pollution & Observation Map
          </h1>
          <p className="mt-1 text-sm text-muted">
            Interactive nighttime lights monitoring integrating NASA VIIRS Black Marble satellite tiles, OpenStreetMap basemaps, live Open-Meteo atmospheric metrics, and verified observer records across India.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMapEngine((prev) => (prev === 'leaflet' ? 'svg' : 'leaflet'))}
            className="rounded-sm border border-line bg-surface px-3 py-2 text-xs font-medium text-muted hover:text-ink"
            title="Toggle between interactive slippy map and lightweight SVG overview"
          >
            {mapEngine === 'leaflet' ? 'Switch to SVG View' : 'Switch to Interactive Map'}
          </button>
          <Link
            to="/observe"
            className="inline-flex items-center justify-center rounded-sm bg-accent px-4 py-2 text-xs font-medium text-bg hover:bg-accent/90"
          >
            + Record Your Site
          </Link>
        </div>
      </div>

      {/* Layer & Filter Control Bar */}
      <div className="mt-6 rounded-sm border border-line bg-surface p-4 space-y-4">
        {/* Layer 1, 2, 3 Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-mono uppercase text-muted text-[11px] font-semibold">
              Map Layers:
            </span>

            {/* Base Map Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-muted">Basemap:</span>
              <select
                value={baseMapProvider}
                onChange={(e) => setBaseMapProvider(e.target.value)}
                className="rounded-sm border border-line bg-bg px-2 py-1 text-xs text-ink focus:border-accent"
              >
                <option value="carto_dark">CARTO Dark Matter (Scientific)</option>
                <option value="osm_standard">OpenStreetMap Standard</option>
              </select>
            </div>

            {/* NASA VIIRS Layer Toggle */}
            <label className="flex items-center gap-1.5 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={showViirsLayer}
                onChange={(e) => setShowViirsLayer(e.target.checked)}
                className="rounded-xs accent-accent"
              />
              <span>NASA VIIRS Black Marble</span>
            </label>

            {/* NASA VIIRS Opacity Slider */}
            {showViirsLayer && (
              <div className="flex items-center gap-2 pl-1 border-l border-line/60">
                <span className="font-mono text-[10px] text-muted uppercase">Opacity:</span>
                <input
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  value={viirsOpacity}
                  onChange={(e) => setViirsOpacity(Number(e.target.value))}
                  className="w-20 accent-accent cursor-pointer"
                  title={`Satellite Opacity: ${Math.round(viirsOpacity * 100)}%`}
                />
                <span className="font-mono text-[10px] text-ink">
                  {Math.round(viirsOpacity * 100)}%
                </span>
              </div>
            )}

            {/* Observation Markers Layer Toggle */}
            <label className="flex items-center gap-1.5 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={showObservationsLayer}
                onChange={(e) => setShowObservationsLayer(e.target.checked)}
                className="rounded-xs accent-accent"
              />
              <span>Observer Markers ({filteredSites.length})</span>
            </label>
          </div>

          <span className="font-mono text-xs text-muted">
            {filteredSites.length} of {observations.length} Sites Active
          </span>
        </div>

        {/* Bortle & City Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-muted uppercase text-[11px] mr-1">Bortle Class:</span>
            <button
              type="button"
              onClick={() => setSelectedBortle('all')}
              className={`rounded-sm px-2.5 py-1 font-mono text-xs transition-colors ${
                selectedBortle === 'all'
                  ? 'bg-accent text-bg font-semibold'
                  : 'border border-line bg-bg text-muted hover:text-ink'
              }`}
            >
              All
            </button>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setSelectedBortle(String(b))}
                className={`rounded-sm px-2 py-1 font-mono text-xs transition-colors ${
                  selectedBortle === String(b)
                    ? 'bg-accent text-bg font-semibold'
                    : 'border border-line bg-bg text-muted hover:text-ink'
                }`}
              >
                Class {b}
              </button>
            ))}
          </div>

          {uniqueCities.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="font-mono text-muted uppercase text-[11px]">Filter City:</span>
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="rounded-sm border border-line bg-bg px-2.5 py-1 text-xs text-ink focus:border-accent"
              >
                <option value="all">All Cities ({observations.length})</option>
                {uniqueCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Main Map View Area */}
      {loading ? (
        <div className="mt-6 rounded-sm border border-line bg-surface p-12 text-center">
          <p className="font-mono text-xs tracking-wider text-muted uppercase">
            Synchronizing live observation network and satellite layers...
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Map Container Canvas */}
          <div className="lg:col-span-2 rounded-sm border border-line bg-surface p-4 flex flex-col justify-between">
            <div className="relative overflow-hidden rounded-sm border border-line/60 bg-[#070c16] min-h-[500px]">
              {mapEngine === 'leaflet' ? (
                /* --- Interactive Leaflet Multi-Layer Map --- */
                <MapContainer
                  center={[22.0, 79.0]} // Geographic center of India
                  zoom={5}
                  minZoom={4}
                  maxZoom={12}
                  scrollWheelZoom={true}
                  className="w-full h-[520px] z-0"
                  attributionControl={true}
                >
                  <MapResizeController />
                  {/* Layer 1: Base Map */}
                  {baseMapProvider === 'carto_dark' ? (
                    <TileLayer
                      url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>'
                      subdomains="abcd"
                      maxZoom={19}
                    />
                  ) : (
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
                      maxZoom={19}
                    />
                  )}

                  {/* Layer 2: NASA VIIRS Black Marble Raster Tile Overlay */}
                  {showViirsLayer && (
                    <TileLayer
                      url="https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png"
                      attribution='Nighttime Lights &copy; <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noreferrer">NASA Earth Science Data / GIBS</a>'
                      opacity={viirsOpacity}
                      maxZoom={8}
                    />
                  )}

                  {/* Layer 3: Urban Sky Watch Approved Observation Markers */}
                  {showObservationsLayer &&
                    filteredSites.map((site) => {
                      if (!site.hasCoordinates) return null
                      const isSelected = activeSite?.id === site.id
                      const icon = createBortleDivIcon(site.bortleScale, isSelected)

                      return (
                        <Marker
                          key={site.id}
                          position={[site.lat, site.lng]}
                          icon={icon}
                          eventHandlers={{
                            click: () => handleSelectSite(site),
                          }}
                        >
                          <Popup className="scientific-map-popup">
                            <div className="font-sans text-xs p-1 space-y-1">
                              <p className="font-semibold text-gray-900">{site.place || site.city}</p>
                              <p className="text-[11px] text-gray-700">
                                Bortle: <strong>Class {site.bortleScale || 'N/A'}</strong>
                                {site.sqm ? ` • SQM: ${site.sqm}` : ''}
                              </p>
                              <p className="text-[10px] text-gray-500">Observer: {site.authorName}</p>
                            </div>
                          </Popup>
                        </Marker>
                      )
                    })}
                </MapContainer>
              ) : (
                /* --- Stylized SVG Overview Canvas (Fallback Mode) --- */
                <div className="flex items-center justify-center p-4">
                  <svg
                    viewBox="0 0 600 650"
                    className="w-full h-auto max-h-[500px]"
                    aria-label="India observation map canvas (SVG Fallback)"
                  >
                    <line x1="50" y1="100" x2="550" y2="100" stroke="#1c2431" strokeDasharray="4" />
                    <line x1="50" y1="250" x2="550" y2="250" stroke="#1c2431" strokeDasharray="4" />
                    <line x1="50" y1="400" x2="550" y2="400" stroke="#1c2431" strokeDasharray="4" />
                    <line x1="50" y1="550" x2="550" y2="550" stroke="#1c2431" strokeDasharray="4" />
                    <line x1="150" y1="50" x2="150" y2="600" stroke="#1c2431" strokeDasharray="4" />
                    <line x1="300" y1="50" x2="300" y2="600" stroke="#1c2431" strokeDasharray="4" />
                    <line x1="450" y1="50" x2="450" y2="600" stroke="#1c2431" strokeDasharray="4" />

                    <path
                      d="M 230 60 L 320 80 L 360 140 L 400 200 L 480 230 L 420 280 L 360 300 L 320 370 L 260 450 L 250 560 L 270 590 L 230 520 L 190 420 L 150 340 L 130 260 L 160 200 L 210 120 Z"
                      fill="#0b1220"
                      stroke="#2a3546"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />

                    {filteredSites.map((site) => {
                      if (!site.hasCoordinates || site.svgX === null) return null
                      const color = getBortleColor(site.bortleScale)
                      const isSelected = activeSite?.id === site.id

                      return (
                        <g
                          key={site.id}
                          className="cursor-pointer transition-transform hover:scale-125"
                          onClick={() => handleSelectSite(site)}
                        >
                          {isSelected && (
                            <circle
                              cx={site.svgX}
                              cy={site.svgY}
                              r="14"
                              fill="none"
                              stroke={color}
                              strokeWidth="1.5"
                              className="animate-ping opacity-75"
                            />
                          )}
                          <circle
                            cx={site.svgX}
                            cy={site.svgY}
                            r={isSelected ? '7' : '5'}
                            fill={color}
                            stroke="#070c16"
                            strokeWidth="1.5"
                          />
                          <text
                            x={site.svgX + 8}
                            y={site.svgY + 4}
                            fill="#e7eef8"
                            fontSize="10"
                            fontFamily="monospace"
                            className="pointer-events-none select-none"
                          >
                            {site.place || site.city}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>
              )}

              {/* Map Floating Legend */}
              <div className="absolute bottom-3 left-3 z-[1000] rounded-sm border border-line/80 bg-surface/90 p-2.5 backdrop-blur-xs text-[10px] font-mono text-muted space-y-1">
                <p className="font-semibold text-ink uppercase">Bortle Scale Legend</p>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#38bdf8]" />
                  <span>Class 1-2: Dark Sky (&gt;21.5 SQM)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#34d399]" />
                  <span>Class 3-4: Rural / Transition</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#fbbf24]" />
                  <span>Class 5-6: Suburban Sky</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#f97316]" />
                  <span>Class 7: Suburban/Urban</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
                  <span>Class 8-9: Urban Light Dome</span>
                </div>
              </div>
            </div>

            {/* Scientific Layer Attribution Footer */}
            <div className="mt-3 flex flex-wrap items-center justify-between text-[11px] text-muted">
              <span>
                Night Lights: <strong className="text-ink font-mono font-normal">NASA VIIRS Black Marble (GIBS)</strong> • Basemap: <strong className="text-ink font-mono font-normal">CARTO / OpenStreetMap</strong>
              </span>
              <span className="font-mono text-[10px]">
                OGC WMTS / EPSG:3857 Web Mercator
              </span>
            </div>
          </div>

          {/* Right Sidebar: Selected Observation Site Details + Live Open-Meteo Weather (Part 2A) */}
          <div className="rounded-sm border border-line bg-surface p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h3 className="font-mono text-xs uppercase text-muted tracking-wider">
                  {activeSite ? 'Inspected Site Details' : 'Observation Site Details'}
                </h3>
                {activeSite && (
                  <button
                    type="button"
                    onClick={() => handleSelectSite(null)}
                    className="font-mono text-[11px] text-accent hover:underline"
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              {activeSite ? (
                <div className="mt-4 space-y-4">
                  {/* Site Header */}
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className="inline-flex rounded-sm px-2 py-0.5 font-mono text-xs font-semibold"
                        style={{
                          backgroundColor: `${getBortleColor(activeSite.bortleScale)}20`,
                          color: getBortleColor(activeSite.bortleScale),
                        }}
                      >
                        Bortle Class {activeSite.bortleScale || 'N/A'}
                      </span>
                      <span className="font-mono text-xs text-muted">
                        {activeSite.observedAt
                          ? new Date(activeSite.observedAt).toLocaleDateString()
                          : ''}
                      </span>
                    </div>
                    <h4 className="mt-2 text-xl font-medium text-ink">
                      {activeSite.place || activeSite.city}
                    </h4>
                    {activeSite.title && (
                      <p className="text-xs text-muted mt-0.5">{activeSite.title}</p>
                    )}
                  </div>

                  {/* Empirical Observations Data */}
                  <div className="space-y-2 text-xs text-muted rounded-sm border border-line/50 bg-bg p-3">
                    <div className="flex justify-between border-b border-line/40 pb-1">
                      <span>Coordinates:</span>
                      <span className="font-mono text-ink">
                        {activeSite.lat ? `${activeSite.lat.toFixed(3)}°N, ${activeSite.lng.toFixed(3)}°E` : 'Approximate'}
                      </span>
                    </div>
                    {activeSite.sqm && (
                      <div className="flex justify-between border-b border-line/40 pb-1">
                        <span>Sky Quality (SQM):</span>
                        <span className="font-mono text-ink font-semibold">
                          {activeSite.sqm} mag/arcsec²
                        </span>
                      </div>
                    )}
                    {activeSite.limitingMagnitude && (
                      <div className="flex justify-between border-b border-line/40 pb-1">
                        <span>Limiting Magnitude (NELM):</span>
                        <span className="font-mono text-ink font-semibold">
                          {activeSite.limitingMagnitude}
                        </span>
                      </div>
                    )}
                    {activeSite.equipment && (
                      <div className="flex justify-between border-b border-line/40 pb-1">
                        <span>Equipment:</span>
                        <span className="text-ink">{activeSite.equipment}</span>
                      </div>
                    )}
                    {activeSite.cloudCover && (
                      <div className="flex justify-between border-b border-line/40 pb-1">
                        <span>Observed Cloud:</span>
                        <span className="text-ink">{activeSite.cloudCover}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-0.5">
                      <span>Observer:</span>
                      <span className="text-ink">{activeSite.authorName}</span>
                    </div>
                  </div>

                  {/* Field Notes */}
                  {activeSite.notes && (
                    <div className="rounded-sm border border-line/60 bg-bg p-3 text-xs text-muted">
                      <p className="font-mono text-[10px] uppercase text-muted font-semibold mb-1">
                        Field Notes:
                      </p>
                      <p className="leading-relaxed">{activeSite.notes}</p>
                    </div>
                  )}

                  {/* Part 2A: Live Open-Meteo Weather for Inspected Site */}
                  <div className="rounded-sm border border-accent/40 bg-[#070c16] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase text-accent font-semibold">
                        Live Atmospheric Weather (Open-Meteo)
                      </span>
                      {siteWeatherLoading && (
                        <span className="font-mono text-[10px] text-muted">Fetching...</span>
                      )}
                    </div>

                    {siteWeatherError && (
                      <p className="text-[11px] text-amber-300 font-mono">{siteWeatherError}</p>
                    )}

                    {siteWeather ? (
                      <div className="space-y-1.5 text-xs">
                        <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                          <div className="rounded-xs border border-line/50 bg-surface p-1.5">
                            <span className="text-[10px] text-muted block">Temperature</span>
                            <span className="text-ink font-semibold">{siteWeather.temperature}°C</span>
                          </div>
                          <div className="rounded-xs border border-line/50 bg-surface p-1.5">
                            <span className="text-[10px] text-muted block">Humidity</span>
                            <span className="text-ink font-semibold">{siteWeather.humidity}%</span>
                          </div>
                          <div className="rounded-xs border border-line/50 bg-surface p-1.5">
                            <span className="text-[10px] text-muted block">Satellite Cloud</span>
                            <span className="text-ink font-semibold">{siteWeather.cloudCover}%</span>
                          </div>
                          <div className="rounded-xs border border-line/50 bg-surface p-1.5">
                            <span className="text-[10px] text-muted block">Wind Speed</span>
                            <span className="text-ink font-semibold">{siteWeather.windSpeed} km/h</span>
                          </div>
                        </div>
                        <p className="text-[10px] text-muted pt-1">
                          Atmospheric model updated {new Date(siteWeather.retrievedAt).toLocaleTimeString()}.
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="mt-8 text-center text-xs text-muted space-y-3">
                  <p>Click any observation pin on the map to inspect Bortle rating, SQM measurements, and live atmospheric conditions.</p>
                  <div className="mt-4 space-y-2 text-left max-h-[350px] overflow-y-auto pr-1">
                    {filteredSites.map((site) => (
                      <button
                        key={site.id}
                        type="button"
                        onClick={() => handleSelectSite(site)}
                        className="w-full text-left rounded-sm border border-line/60 bg-bg p-2.5 hover:border-accent transition-colors flex items-center justify-between"
                      >
                        <div>
                          <p className="font-medium text-ink text-xs">{site.place || site.city}</p>
                          <p className="text-[10px] text-muted">{site.city || site.state || 'India'}</p>
                        </div>
                        <span
                          className="font-mono text-[10px] font-semibold"
                          style={{ color: getBortleColor(site.bortleScale) }}
                        >
                          Bortle {site.bortleScale || '-'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Deferred Bhuvan Integration Status (Part 4) */}
            <div className="mt-6 border-t border-line/40 pt-3 text-[11px] text-muted">
              <span className="font-mono uppercase text-[10px] text-muted block">
                ISRO Bhuvan OGC Status:
              </span>
              <p className="text-[10px] leading-tight mt-0.5">
                Direct browser WMS/WMTS connection deferred due to NRSC SSL handshake boundaries and CORS policies. To be enabled via a future dedicated domestic backend proxy.
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
