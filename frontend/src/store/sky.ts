import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { STARS, CONSTELLATIONS } from '../data/stars'
import type { Star, ObservationTarget, ObservationPlan } from '../types'

export const useSkyStore = defineStore('sky', () => {
  const viewDate = ref(new Date())
  const zoom = ref(1.0)
  const panX = ref(0)
  const panY = ref(0)
  const showLabels = ref(true)
  const showConstLines = ref(true)
  const showGrid = ref(true)
  const selectedStar = ref<Star | null>(null)
  const searchQuery = ref('')
  const latitude = ref(39.9) // Beijing default

  const localSiderealTime = computed(() => {
    const d = viewDate.value
    const jd = d.getTime() / 86400000 + 2440587.5
    const T = (jd - 2451545.0) / 36525.0
    let lst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + T * T * (0.000387933 - T / 38710000)
    lst = ((lst % 360) + 360) % 360
    return lst / 15 // convert to hours
  })

  const filteredStars = computed(() => {
    if (!searchQuery.value) return []
    const q = searchQuery.value.toLowerCase()
    return STARS.filter(s => s.name.toLowerCase().includes(q)).slice(0, 5)
  })

  function projectStar(ra: number, dec: number, cx: number, cy: number, scale: number): [number, number] {
    const ha = (localSiderealTime.value - ra) * 15 * Math.PI / 180
    const decRad = dec * Math.PI / 180
    const latRad = latitude.value * Math.PI / 180

    const alt = Math.asin(Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad) * Math.cos(ha))
    const az = Math.atan2(-Math.cos(decRad) * Math.sin(ha), Math.sin(decRad) * Math.cos(latRad) - Math.cos(decRad) * Math.sin(latRad) * Math.cos(ha))

    if (alt < -0.1) return [-999, -999] // below horizon

    const r = (Math.PI / 2 - alt) * scale * 0.45
    const x = cx + panX.value + r * Math.sin(az)
    const y = cy + panY.value - r * Math.cos(az)
    return [x, y]
  }

  function starRadius(mag: number): number {
    return Math.max(1, 5 - mag) * zoom.value
  }

  function spectralColor(spectral: string): string {
    const colors: Record<string, string> = {
      'O': '#9bb0ff', 'B': '#aabfff', 'A': '#cad7ff',
      'F': '#f8f7ff', 'G': '#fff4ea', 'K': '#ffd2a1', 'M': '#ffcc6f'
    }
    return colors[spectral] || '#ffffff'
  }

  function selectStar(x: number, y: number, cx: number, cy: number, scale: number) {
    let closest: Star | null = null
    let minDist = 20
    for (const star of STARS) {
      const [sx, sy] = projectStar(star.ra, star.dec, cx, cy, scale)
      const dist = Math.hypot(sx - x, sy - y)
      if (dist < minDist) { minDist = dist; closest = star }
    }
    selectedStar.value = closest
  }

  const observationPlan = ref<ObservationPlan | null>(null)

  function computeAlt(ra: number, dec: number, lstHours: number, lat: number): number {
    const ha = (lstHours - ra) * 15 * Math.PI / 180
    const decRad = dec * Math.PI / 180
    const latRad = lat * Math.PI / 180
    return Math.asin(Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad) * Math.cos(ha)) * 180 / Math.PI
  }

  function computeLST(date: Date): number {
    const jd = date.getTime() / 86400000 + 2440587.5
    const T = (jd - 2451545.0) / 36525.0
    let lst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + T * T * (0.000387933 - T / 38710000)
    lst = ((lst % 360) + 360) % 360
    return lst / 15
  }

  function generateObservationPlan() {
    const date = viewDate.value
    const lat = latitude.value
    const targets: ObservationTarget[] = []

    const anchor = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0)
    const windowStart = anchor.getTime()

    const constellationMap = new Map<number, { name: string; nameCn: string }>()
    for (const c of CONSTELLATIONS) {
      for (const idx of c.stars) {
        constellationMap.set(idx, { name: c.name, nameCn: c.nameCn })
      }
    }

    for (let si = 0; si < STARS.length; si++) {
      const star = STARS[si]
      const cInfo = constellationMap.get(si) || { name: '', nameCn: '' }

      let maxAlt = -Infinity
      let transitTs = 0
      let riseTs = -1
      let setTs = -1
      const altThreshold = 15

      for (let step = 0; step <= 96; step++) {
        const ts = windowStart + step * 15 * 60 * 1000
        const t = new Date(ts)
        const lst = computeLST(t)
        const alt = computeAlt(star.ra, star.dec, lst, lat)

        if (alt > maxAlt) {
          maxAlt = alt
          transitTs = ts
        }

        if (alt >= altThreshold && riseTs < 0) {
          riseTs = ts
        }
        if (alt >= altThreshold) {
          setTs = ts
        }
      }

      if (maxAlt < altThreshold) continue

      targets.push({
        star,
        constellation: cInfo.name,
        constellationCn: cInfo.nameCn,
        riseTime: riseTs,
        transitTime: transitTs,
        setTime: setTs,
        maxAlt
      })
    }

    targets.sort((a, b) => {
      if (a.transitTime !== b.transitTime) return a.transitTime - b.transitTime
      return a.star.mag - b.star.mag
    })

    observationPlan.value = { anchorDate: new Date(anchor), latitude: lat, targets }
  }

  function jumpToObservation(ts: number) {
    viewDate.value = new Date(ts)
  }

  return {
    viewDate, zoom, panX, panY, showLabels, showConstLines, showGrid,
    selectedStar, searchQuery, latitude, localSiderealTime, filteredStars,
    projectStar, starRadius, spectralColor, selectStar,
    STARS, CONSTELLATIONS,
    observationPlan, generateObservationPlan, jumpToObservation
  }
})
