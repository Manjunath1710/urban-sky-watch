import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { BORTLE_OPTIONS } from '../../lib/bortle.js'
import {
  createObservation,
  getObservationById,
  OBSERVATION_STATUS,
  updateObservation,
} from '../../lib/firestore/index.js'
import {
  fetchCurrentWeather,
  resolveLocationCoordinates,
  validateCoordinates,
} from '../../lib/weather/openMeteo.js'

function toLocalDateTimeInputValue(dateInput) {
  const date = dateInput ? new Date(dateInput) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function ObservePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const editId = searchParams.get('edit')

  const [loadingInitial, setLoadingInitial] = useState(Boolean(editId))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Form state
  const [place, setPlace] = useState('')
  const [title, setTitle] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [placeName, setPlaceName] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [bortleScale, setBortleScale] = useState(6)
  const [observedAt, setObservedAt] = useState(() => toLocalDateTimeInputValue())
  const [sqm, setSqm] = useState('')
  const [limitingMagnitude, setLimitingMagnitude] = useState('')
  const [photosInput, setPhotosInput] = useState('')
  const [cloudCover, setCloudCover] = useState('Clear (<10%)')
  const [equipment, setEquipment] = useState('Naked Eye')
  const [notes, setNotes] = useState('')
  const [existingStatus, setExistingStatus] = useState(OBSERVATION_STATUS.DRAFT)

  // Optional live meteorological context state
  const [weatherContext, setWeatherContext] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [weatherNotice, setWeatherNotice] = useState('')
  const [geoNotice, setGeoNotice] = useState('')

  function handleFillCoordsFromCity() {
    setGeoNotice('')
    const coords = resolveLocationCoordinates(null, city, place)
    if (!coords) {
      setGeoNotice(
        'City not found in built-in India coordinates list. Please enter latitude and longitude manually or use GPS.',
      )
      return
    }
    setLatitude(String(coords.lat))
    setLongitude(String(coords.lng))
  }

  function handleUseCurrentGps() {
    setGeoNotice('')
    if (!navigator?.geolocation) {
      setGeoNotice('Browser geolocation is not supported in this environment.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(4))
        setLongitude(pos.coords.longitude.toFixed(4))
      },
      (geoErr) => {
        setGeoNotice(geoErr.message || 'Unable to read GPS coordinates from browser.')
      },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  async function handleFetchWeatherContext() {
    setWeatherNotice('')
    let coords = null
    if (latitude.trim() !== '' && longitude.trim() !== '') {
      const validation = validateCoordinates(latitude, longitude)
      if (!validation.valid) {
        setWeatherNotice(validation.error)
        return
      }
      coords = { lat: validation.lat, lng: validation.lng }
    } else {
      coords = resolveLocationCoordinates(null, city, place)
    }

    if (!coords) {
      setWeatherNotice(
        'Please enter coordinates or a recognizable city/place (e.g. Bengaluru, Mumbai, Pune, Delhi, Kodaikanal, Hanle) to query atmospheric readings.',
      )
      return
    }

    setWeatherLoading(true)
    try {
      const data = await fetchCurrentWeather(coords.lat, coords.lng)
      setWeatherContext(data)
    } catch (err) {
      setWeatherNotice(err.message || 'Atmospheric service unavailable.')
    } finally {
      setWeatherLoading(false)
    }
  }

  useEffect(() => {
    async function loadExisting() {
      if (!editId) return
      setLoadingInitial(true)
      try {
        const doc = await getObservationById(editId)
        if (!doc) {
          setError('Observation record not found.')
          return
        }
        if (doc.authorId !== user?.uid) {
          setError('Unauthorized: You can only edit observations you authored.')
          return
        }
        if (doc.status !== OBSERVATION_STATUS.DRAFT && doc.status !== OBSERVATION_STATUS.PENDING) {
          setError(`Observations with status "${doc.status}" cannot be modified.`)
          return
        }

        setPlace(doc.place || '')
        setTitle(doc.title || '')
        setCity(doc.city || '')
        setStateName(doc.state || '')
        setPlaceName(doc.location?.placeName || '')
        setLatitude(
          doc.location?.latitude !== undefined && doc.location?.latitude !== null
            ? String(doc.location.latitude)
            : '',
        )
        setLongitude(
          doc.location?.longitude !== undefined && doc.location?.longitude !== null
            ? String(doc.location.longitude)
            : '',
        )
        setBortleScale(doc.bortleScale || 6)
        if (doc.observedAt) {
          setObservedAt(toLocalDateTimeInputValue(doc.observedAt))
        }
        setSqm(doc.sqm !== null && doc.sqm !== undefined ? String(doc.sqm) : '')
        setLimitingMagnitude(
          doc.limitingMagnitude !== null && doc.limitingMagnitude !== undefined
            ? String(doc.limitingMagnitude)
            : '',
        )
        setPhotosInput(Array.isArray(doc.photos) ? doc.photos.join(', ') : '')
        setCloudCover(doc.cloudCover || 'Clear (<10%)')
        setEquipment(doc.equipment || 'Naked Eye')
        setNotes(doc.notes || '')
        setExistingStatus(doc.status || OBSERVATION_STATUS.DRAFT)
      } catch (err) {
        setError(err.message || 'Failed to load existing observation.')
      } finally {
        setLoadingInitial(false)
      }
    }

    loadExisting()
  }, [editId, user?.uid])

  async function handleSave(targetStatus) {
    setError('')
    setSuccessMsg('')

    const effectivePlace = place.trim() || city.trim()
    if (!effectivePlace) {
      setError('Please provide an observation place or city name.')
      return
    }

    const hasLat = latitude.trim() !== ''
    const hasLng = longitude.trim() !== ''
    if (hasLat !== hasLng) {
      setError('Please provide both latitude and longitude, or leave both blank.')
      return
    }

    let parsedCoords = null
    if (hasLat && hasLng) {
      const validation = validateCoordinates(latitude, longitude)
      if (!validation.valid) {
        setError(validation.error)
        return
      }
      parsedCoords = { lat: validation.lat, lng: validation.lng }
    }

    if (sqm.trim() !== '') {
      const sqmNum = Number(sqm)
      if (Number.isNaN(sqmNum) || sqmNum < 10 || sqmNum > 25) {
        setError('SQM reading must be between 10 and 25 mag/arcsec².')
        return
      }
    }

    if (limitingMagnitude.trim() !== '') {
      const nelmNum = Number(limitingMagnitude)
      if (Number.isNaN(nelmNum) || nelmNum < 0 || nelmNum > 10) {
        setError('Limiting magnitude (NELM) must be between 0 and 10.')
        return
      }
    }

    const parsedDate = observedAt ? new Date(observedAt) : new Date()
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Please provide a valid observation date and time.')
      return
    }

    setSubmitting(true)
    try {
      const parsedPhotos = photosInput
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)

      const locationPayload = {}
      if (placeName.trim()) {
        locationPayload.placeName = placeName.trim()
      }
      if (parsedCoords) {
        locationPayload.latitude = parsedCoords.lat
        locationPayload.longitude = parsedCoords.lng
      }

      const payload = {
        place: effectivePlace,
        title: title.trim() || `Observation at ${effectivePlace}`,
        city: city.trim() || effectivePlace,
        state: stateName.trim(),
        location: Object.keys(locationPayload).length > 0 ? locationPayload : null,
        bortleScale: bortleScale ? Number(bortleScale) : null,
        observedAt: parsedDate.toISOString(),
        sqm: sqm.trim() !== '' ? Number(sqm) : null,
        limitingMagnitude: limitingMagnitude.trim() !== '' ? Number(limitingMagnitude) : null,
        photos: parsedPhotos,
        cloudCover,
        equipment: equipment.trim(),
        notes: notes.trim(),
        status: targetStatus,
      }

      if (editId) {
        await updateObservation(editId, payload, user)
        setSuccessMsg(
          targetStatus === OBSERVATION_STATUS.PENDING
            ? 'Observation updated and submitted for review!'
            : 'Draft changes saved successfully.',
        )
      } else {
        await createObservation(payload, user)
        setSuccessMsg(
          targetStatus === OBSERVATION_STATUS.PENDING
            ? 'Observation successfully submitted for moderation review!'
            : 'Draft saved to your observer dashboard.',
        )
      }

      setTimeout(() => {
        navigate('/dashboard')
      }, 1200)
    } catch (err) {
      setError(err.message || 'Failed to save observation.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loadingInitial) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center px-4">
        <p className="font-mono text-xs tracking-wider text-muted uppercase">
          Loading observation record...
        </p>
      </div>
    )
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-xs tracking-wide text-accent uppercase">
            {editId ? `Edit Record • ${existingStatus.toUpperCase()}` : 'New Sky Record'}
          </p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            {editId ? 'Update Sky Observation' : 'Submit Sky Observation'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Record urban light pollution levels, Bortle scale estimate, and visible celestial features.
          </p>
        </div>
        <Link
          to="/dashboard"
          className="rounded-sm border border-line bg-surface px-3 py-2 text-xs text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
        >
          ← Back to Dashboard
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-sm border border-red-500/40 bg-red-950/20 p-4 text-sm text-red-200"
        >
          <p className="font-mono text-xs font-semibold text-red-400">Submission Error</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mt-6 rounded-sm border border-emerald-500/40 bg-emerald-950/20 p-4 text-sm text-emerald-200"
        >
          <p className="font-mono text-xs font-semibold text-emerald-400">Success</p>
          <p className="mt-1">{successMsg}</p>
        </div>
      )}

      <form onSubmit={(e) => e.preventDefault()} className="mt-8 space-y-6">
        <div className="rounded-sm border border-line bg-surface p-6 sm:p-8 space-y-6">
          <h2 className="text-base font-medium text-ink border-b border-line/60 pb-3">
            Location & Observation Date
          </h2>

          <div>
            <label
              htmlFor="place"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Observation Place / Site *
            </label>
            <input
              id="place"
              type="text"
              required
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              placeholder="e.g. Hebbal Lake Observatory, Kodaikanal Solar Observatory, Rooftop Site"
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="city"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                City / Town (Optional)
              </label>
              <input
                id="city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru, Pune, Delhi"
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
            </div>

            <div>
              <label
                htmlFor="stateName"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                State / Territory (Optional)
              </label>
              <input
                id="stateName"
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="e.g. Karnataka, Maharashtra"
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="placeName"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                Specific Locality / Site
              </label>
              <input
                id="placeName"
                type="text"
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="e.g. Bellandur Lake Terrace, IIA Campus"
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
            </div>

            <div>
              <label
                htmlFor="observedAt"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                Date & Local Time
              </label>
              <input
                id="observedAt"
                type="datetime-local"
                value={observedAt}
                onChange={(e) => setObservedAt(e.target.value)}
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-line/40 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs tracking-wide text-muted uppercase">
                Geographic Coordinates (Optional — enables exact map pin)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleFillCoordsFromCity}
                  className="rounded-sm border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-ink hover:bg-surface-2/80"
                >
                  Fill from City
                </button>
                <button
                  type="button"
                  onClick={handleUseCurrentGps}
                  className="rounded-sm border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-ink hover:bg-surface-2/80"
                >
                  Use Browser GPS
                </button>
              </div>
            </div>

            {geoNotice && (
              <p className="font-mono text-xs text-amber-300">{geoNotice}</p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="latitude"
                  className="block font-mono text-xs tracking-wide text-muted uppercase"
                >
                  Latitude (°N)
                </label>
                <input
                  id="latitude"
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="e.g. 12.9716"
                  className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="longitude"
                  className="block font-mono text-xs tracking-wide text-muted uppercase"
                >
                  Longitude (°E)
                </label>
                <input
                  id="longitude"
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="e.g. 77.5946"
                  className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-sm border border-line bg-surface p-6 sm:p-8 space-y-6">
          <h2 className="text-base font-medium text-ink border-b border-line/60 pb-3">
            Light Pollution & Sky Conditions
          </h2>

          <div>
            <label
              htmlFor="title"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Observation Title / Headline
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Clear winter night sky reading from south Bengaluru"
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
            />
          </div>

          <div>
            <label
              htmlFor="bortleScale"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Bortle Dark-Sky Scale Rating (1 to 9) *
            </label>
            <select
              id="bortleScale"
              value={bortleScale}
              onChange={(e) => setBortleScale(Number(e.target.value))}
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
            >
              {BORTLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-muted">
              Class 1 is an unpolluted wilderness sky; Class 8-9 represents heavy urban light dome.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="limitingMagnitude"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                Limiting Mag (NELM)
              </label>
              <input
                id="limitingMagnitude"
                type="number"
                step="0.1"
                min="0"
                max="8"
                value={limitingMagnitude}
                onChange={(e) => setLimitingMagnitude(e.target.value)}
                placeholder="e.g. 4.2"
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
            </div>

            <div>
              <label
                htmlFor="cloudCover"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                Cloud Cover
              </label>
              <select
                id="cloudCover"
                value={cloudCover}
                onChange={(e) => setCloudCover(e.target.value)}
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              >
                <option value="Clear (<10%)">Clear (&lt;10%)</option>
                <option value="Few Clouds (10-25%)">Few Clouds (10-25%)</option>
                <option value="Scattered Clouds (25-50%)">Scattered Clouds (25-50%)</option>
                <option value="Broken Clouds (50-85%)">Broken Clouds (50-85%)</option>
                <option value="Overcast (>85%)">Overcast (&gt;85%)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="equipment"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                Equipment Used
              </label>
              <input
                id="equipment"
                type="text"
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
                placeholder="e.g. Naked Eye, 10x50 Binoculars"
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
            </div>
          </div>

          {/* Optional Atmospheric Conditions Assistant */}
          <div className="rounded-sm border border-line/60 bg-bg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-xs uppercase text-accent font-semibold">
                  Live Atmospheric Context (Open-Meteo)
                </p>
                <p className="text-[11px] text-muted">
                  Optional reference for local temperature, humidity, and satellite cloud estimate.
                </p>
              </div>
              <button
                type="button"
                disabled={weatherLoading}
                onClick={handleFetchWeatherContext}
                className="rounded-sm border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink hover:bg-surface-2/80 disabled:opacity-60"
              >
                {weatherLoading ? 'Querying Open-Meteo...' : 'Query Current Conditions'}
              </button>
            </div>

            {weatherNotice && (
              <p className="text-xs text-amber-300 font-mono">{weatherNotice}</p>
            )}

            {weatherContext && (
              <div className="border-t border-line/40 pt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-xs">
                  <div className="rounded-xs border border-line/50 bg-surface p-2">
                    <span className="text-[10px] text-muted block uppercase">Temperature</span>
                    <span className="text-ink font-semibold">{weatherContext.temperature}°C</span>
                  </div>
                  <div className="rounded-xs border border-line/50 bg-surface p-2">
                    <span className="text-[10px] text-muted block uppercase">Humidity</span>
                    <span className="text-ink font-semibold">{weatherContext.humidity}%</span>
                  </div>
                  <div className="rounded-xs border border-line/50 bg-surface p-2">
                    <span className="text-[10px] text-muted block uppercase">Cloud Cover</span>
                    <span className="text-ink font-semibold">{weatherContext.cloudCover}%</span>
                  </div>
                  <div className="rounded-xs border border-line/50 bg-surface p-2">
                    <span className="text-[10px] text-muted block uppercase">Wind Speed</span>
                    <span className="text-ink font-semibold">{weatherContext.windSpeed} km/h</span>
                  </div>
                </div>
                <p className="text-[10px] text-muted">
                  Source: Open-Meteo (sampled {new Date(weatherContext.retrievedAt).toLocaleTimeString()}). Note: Weather satellite cloud cover is for atmospheric context only; enter your actual observed visual sky estimate in the field above.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sqm"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                User-Reported SQM (mag/arcsec²)
              </label>
              <input
                id="sqm"
                type="number"
                step="0.01"
                min="10"
                max="25"
                value={sqm}
                onChange={(e) => setSqm(e.target.value)}
                placeholder="e.g. 19.85"
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
              <p className="mt-1 text-[11px] text-muted">
                Optional Sky Quality Meter reading if device available.
              </p>
            </div>

            <div>
              <label
                htmlFor="photos"
                className="block font-mono text-xs tracking-wide text-muted uppercase"
              >
                Optional Photo URLs
              </label>
              <input
                id="photos"
                type="text"
                value={photosInput}
                onChange={(e) => setPhotosInput(e.target.value)}
                placeholder="Comma-separated image URLs (e.g. https://...)"
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
              />
              <p className="mt-1 text-[11px] text-muted">
                Links to captured sky photographs or light dome records.
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="notes"
              className="block font-mono text-xs tracking-wide text-muted uppercase"
            >
              Observer Field Notes & Description
            </label>
            <textarea
              id="notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Describe sky clarity, Milky Way presence, artificial lighting sources, constellation visibility (e.g. Orion, Ursa Major), and horizon glare."
              className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-hidden focus:ring-1 focus:ring-accent"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSave(OBSERVATION_STATUS.DRAFT)}
            className="inline-flex items-center justify-center rounded-sm border border-line bg-surface px-5 py-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {submitting ? 'Saving...' : 'Save as Draft'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSave(OBSERVATION_STATUS.PENDING)}
            className="inline-flex items-center justify-center rounded-sm bg-accent px-5 py-3 text-sm font-medium text-bg transition-colors hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {submitting ? 'Submitting...' : 'Submit for Moderation'}
          </button>
        </div>
      </form>
    </section>
  )
}
