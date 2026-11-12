/**
 * Urban Sky Watch — Open-Meteo Weather Integration
 *
 * Uses the free, open-data Open-Meteo Weather Forecast API.
 * No API key required.
 * Provides actual atmospheric measurements:
 * - Temperature (°C)
 * - Relative Humidity (%)
 * - Cloud Cover (%)
 * - Wind Speed (km/h)
 *
 * Includes in-memory request deduplication and caching with a 5-minute TTL.
 */

export const CITY_COORDINATES = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  pune: { lat: 18.5204, lng: 73.8567 },
  delhi: { lat: 28.6139, lng: 77.209 },
  'new delhi': { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  kodaikanal: { lat: 10.2381, lng: 77.4892 },
  nainital: { lat: 29.3919, lng: 79.4542 },
  ladakh: { lat: 34.1526, lng: 77.5771 },
  hanle: { lat: 32.7794, lng: 78.9642 },
}

/**
 * Resolves coordinates from location object or text name.
 */
export function resolveLocationCoordinates(locationObj, cityName, placeName) {
  if (locationObj?.latitude && locationObj?.longitude) {
    return { lat: Number(locationObj.latitude), lng: Number(locationObj.longitude) }
  }

  const queryKey = (cityName || placeName || '').toLowerCase().trim()
  if (CITY_COORDINATES[queryKey]) {
    return CITY_COORDINATES[queryKey]
  }

  // Partial match check
  for (const [key, coords] of Object.entries(CITY_COORDINATES)) {
    if (queryKey.includes(key) || key.includes(queryKey)) {
      return coords
    }
  }

  return null
}

const weatherCache = new Map()
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

function getCacheKey(lat, lng) {
  return `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`
}

/**
 * Validates coordinate numbers.
 * @param {number|string} lat
 * @param {number|string} lng
 * @returns {{ valid: boolean, error?: string, lat?: number, lng?: number }}
 */
export function validateCoordinates(lat, lng) {
  const numLat = Number(lat)
  const numLng = Number(lng)

  if (Number.isNaN(numLat) || numLat < -90 || numLat > 90) {
    return { valid: false, error: 'Invalid latitude. Must be between -90 and 90.' }
  }
  if (Number.isNaN(numLng) || numLng < -180 || numLng > 180) {
    return { valid: false, error: 'Invalid longitude. Must be between -180 and 180.' }
  }

  return { valid: true, lat: numLat, lng: numLng }
}

/**
 * Fetch current atmospheric weather for a given latitude and longitude.
 * @param {number|string} latitude
 * @param {number|string} longitude
 * @param {object} [options]
 * @param {boolean} [options.bypassCache=false]
 * @returns {Promise<object>}
 */
export async function fetchCurrentWeather(latitude, longitude, { bypassCache = false } = {}) {
  const validation = validateCoordinates(latitude, longitude)
  if (!validation.valid) {
    throw new Error(validation.error)
  }

  const { lat, lng } = validation
  const cacheKey = getCacheKey(lat, lng)

  // 1. Check in-memory cache
  if (!bypassCache && weatherCache.has(cacheKey)) {
    const cached = weatherCache.get(cacheKey)
    if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data
    }
    weatherCache.delete(cacheKey)
  }

  // 2. Query Open-Meteo Forecast API
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,cloud_cover,wind_speed_10m`

  try {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`Open-Meteo service responded with status ${response.status}`)
    }

    const json = await response.json()
    if (!json.current) {
      throw new Error('Unexpected API response structure from Open-Meteo.')
    }

    const current = json.current
    const units = json.current_units || {}

    const result = {
      latitude: json.latitude ?? lat,
      longitude: json.longitude ?? lng,
      temperature: current.temperature_2m ?? null,
      humidity: current.relative_humidity_2m ?? null,
      cloudCover: current.cloud_cover ?? null,
      windSpeed: current.wind_speed_10m ?? null,
      units: {
        temperature: units.temperature_2m || '°C',
        humidity: units.relative_humidity_2m || '%',
        cloudCover: units.cloud_cover || '%',
        windSpeed: units.wind_speed_10m || 'km/h',
      },
      retrievedAt: new Date().toISOString(),
      source: 'Open-Meteo Weather API (CC BY 4.0)',
      isCached: false,
    }

    // Cache the result
    weatherCache.set(cacheKey, {
      data: { ...result, isCached: true },
      timestamp: Date.now(),
    })

    return result
  } catch (err) {
    console.warn(`Weather fetch failed for (${lat}, ${lng}):`, err)
    throw new Error(
      `Atmospheric conditions unavailable: ${err.message || 'Network error reaching Open-Meteo'}`,
    )
  }
}
