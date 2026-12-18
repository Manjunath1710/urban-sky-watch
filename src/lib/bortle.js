/**
 * Urban Sky Watch — Bortle Dark-Sky Scale (Classes 1–9)
 * Shared classification options, labels, and colour mappings across
 * Submission, Dashboard, Community, Admin Moderation, and Map views.
 */

export const BORTLE_OPTIONS = [
  { value: 1, label: 'Class 1: Excellent Dark Sky (Zodiacal light, M33 direct vision)' },
  { value: 2, label: 'Class 2: Typical Truly Dark Sky (Milky Way highly structured)' },
  { value: 3, label: 'Class 3: Rural Sky (Some light pollution evident on horizon)' },
  { value: 4, label: 'Class 4: Rural/Suburban Transition (Light domes visible over cities)' },
  { value: 5, label: 'Class 5: Suburban Sky (Milky Way very weak, washed out near horizon)' },
  { value: 6, label: 'Class 6: Bright Suburban Sky (Milky Way only visible near zenith)' },
  { value: 7, label: 'Class 7: Suburban/Urban Transition (Milky Way completely invisible)' },
  { value: 8, label: 'Class 8: City Sky (Sky glow bright white or orange, few constellations visible)' },
  { value: 9, label: 'Class 9: Inner-City Sky (Only Moon, bright planets, and few brightest stars visible)' },
]

export function getBortleColor(bortle) {
  if (!bortle) return '#93a0b4'
  const scale = Number(bortle)
  if (scale <= 2) return '#38bdf8' // Deep dark blue / cyan
  if (scale <= 4) return '#34d399' // Rural / green
  if (scale <= 6) return '#fbbf24' // Suburban / yellow
  if (scale <= 7) return '#f97316' // Orange
  return '#ef4444' // Heavy city glow / red
}

export function getBortleBadgeClasses(bortle) {
  if (!bortle) return 'border-slate-500/40 bg-slate-950/40 text-slate-300'
  const scale = Number(bortle)
  if (scale <= 2) return 'border-sky-500/40 bg-sky-950/40 text-sky-300'
  if (scale <= 4) return 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
  if (scale <= 6) return 'border-yellow-500/40 bg-yellow-950/40 text-yellow-300'
  if (scale <= 7) return 'border-orange-500/40 bg-orange-950/40 text-orange-300'
  return 'border-red-500/40 bg-red-950/40 text-red-300'
}
