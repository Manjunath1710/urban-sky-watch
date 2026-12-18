/**
 * Urban Sky Watch — Scientific Logic & Geospatial Resolution Tests
 *
 * Verifies:
 * 1. Bortle Dark-Sky Scale classes 1–9 and consistent colour mapping
 * 2. Coordinate validation boundaries (-90..90, -180..180)
 * 3. Coordinate resolution priority (explicit coordinates > city/place fallback)
 */

import assert from 'node:assert/strict'
import { BORTLE_OPTIONS, getBortleBadgeClasses, getBortleColor } from '../src/lib/bortle.js'
import { resolveLocationCoordinates, validateCoordinates } from '../src/lib/weather/openMeteo.js'

console.log('--- URBAN SKY WATCH SCIENTIFIC LOGIC TEST SUITE ---')

// 1. Bortle scale 1–9 coverage
assert.equal(BORTLE_OPTIONS.length, 9)
assert.deepEqual(
  BORTLE_OPTIONS.map((o) => o.value),
  [1, 2, 3, 4, 5, 6, 7, 8, 9],
)

for (let b = 1; b <= 9; b++) {
  const color = getBortleColor(b)
  const badge = getBortleBadgeClasses(b)
  assert.ok(color.startsWith('#'), `Expected hex color for Bortle ${b}`)
  assert.ok(badge.length > 0, `Expected badge classes for Bortle ${b}`)
}
assert.equal(getBortleColor(null), '#93a0b4')
console.log('✓ Bortle classes 1–9 and colour mapping verified')

// 2. Coordinate validation
assert.equal(validateCoordinates(12.9716, 77.5946).valid, true)
assert.equal(validateCoordinates(91, 77.5946).valid, false)
assert.equal(validateCoordinates(-91, 77.5946).valid, false)
assert.equal(validateCoordinates(12.9716, 181).valid, false)
assert.equal(validateCoordinates(12.9716, -181).valid, false)
assert.equal(validateCoordinates('invalid', 77.5946).valid, false)
console.log('✓ Coordinate bounds validation verified')

// 3. Coordinate resolution priority
const explicit = resolveLocationCoordinates(
  { latitude: 12.3051, longitude: 76.6551, placeName: 'Chamundi Hill' },
  'Bengaluru',
  'Mysuru',
)
assert.deepEqual(explicit, { lat: 12.3051, lng: 76.6551 })

const partialCity = resolveLocationCoordinates(null, '', 'Hebbal Lake, Bengaluru')
assert.deepEqual(partialCity, { lat: 12.9716, lng: 77.5946 })

const unknown = resolveLocationCoordinates(null, 'Unknown Village', 'Remote Ridge')
assert.equal(unknown, null)
console.log('✓ Coordinate resolution priority verified')

console.log('\n✓ ALL SCIENTIFIC LOGIC TESTS PASSED')
