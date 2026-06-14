import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { STARS, CONSTELLATIONS } from '../data/stars'
import type {
  Star,
  HorizontalCoords,
  ObservationTarget,
  ObservationScheduleItem,
  ObservationPlan,
} from '../types'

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
  const observationPlan = ref<ObservationPlan | null>(null)
  const planDurationHours = ref(3)
  const planMinAltitude = ref(15)
  const planMaxMagnitude = ref(3.0)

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

  function computeHorizontalCoords(ra: number, dec: number, date: Date, lat: number): HorizontalCoords {
    const jd = date.getTime() / 86400000 + 2440587.5
    const T = (jd - 2451545.0) / 36525.0
    let lst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + T * T * (0.000387933 - T / 38710000)
    lst = ((lst % 360) + 360) % 360
    const lstHours = lst / 15

    const ha = (lstHours - ra) * 15 * Math.PI / 180
    const decRad = dec * Math.PI / 180
    const latRad = lat * Math.PI / 180

    const alt = Math.asin(Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad) * Math.cos(ha))
    const az = Math.atan2(-Math.cos(decRad) * Math.sin(ha), Math.sin(decRad) * Math.cos(latRad) - Math.cos(decRad) * Math.sin(latRad) * Math.cos(ha))

    return {
      alt: alt * 180 / Math.PI,
      az: ((az * 180 / Math.PI) % 360 + 360) % 360,
    }
  }

  function computeRiseSetAz(ra: number, dec: number, lat: number): { riseAz: number; setAz: number; transitAlt: number; visible: boolean } {
    const decRad = dec * Math.PI / 180
    const latRad = lat * Math.PI / 180

    const cosH0 = -Math.tan(latRad) * Math.tan(decRad)
    const transitAltRad = Math.asin(Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad))

    if (cosH0 > 1) {
      return { riseAz: NaN, setAz: NaN, transitAlt: transitAltRad * 180 / Math.PI, visible: false }
    }
    if (cosH0 < -1) {
      return { riseAz: 90, setAz: 270, transitAlt: transitAltRad * 180 / Math.PI, visible: true }
    }

    const H0 = Math.acos(cosH0)
    const sinAzRise = -Math.sin(H0) / Math.cos(latRad)
    const cosAzRise = (Math.sin(decRad) + Math.sin(latRad) * cosH0) / (Math.cos(latRad) * Math.cos(H0))
    const riseAz = ((Math.atan2(sinAzRise, cosAzRise) * 180 / Math.PI) % 360 + 360) % 360
    const setAz = 360 - riseAz

    return {
      riseAz,
      setAz,
      transitAlt: transitAltRad * 180 / Math.PI,
      visible: true,
    }
  }

  function azToCompass(az: number): string {
    const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
    const idx = Math.round(az / 45) % 8
    return dirs[idx]
  }

  function findRiseTime(ra: number, dec: number, startDate: Date, lat: number, horizonDeg: number = 0): Date | null {
    const stepMinutes = 5
    const searchHours = 24
    const h0Rad = horizonDeg * Math.PI / 180
    const decRad = dec * Math.PI / 180
    const latRad = lat * Math.PI / 180
    const cosH0 = (Math.sin(h0Rad) - Math.sin(latRad) * Math.sin(decRad)) / (Math.cos(latRad) * Math.cos(decRad))

    if (cosH0 > 1) return null
    if (cosH0 < -1) return new Date(startDate)

    const H0Hours = (Math.acos(cosH0) * 180 / Math.PI) / 15

    for (let t = 0; t < searchHours * 60; t += stepMinutes) {
      const d = new Date(startDate.getTime() + t * 60000)
      const coords = computeHorizontalCoords(ra, dec, d, lat)
      if (coords.alt > horizonDeg) {
        return d
      }
    }
    return null
  }

  function computeVisibilityWindow(ra: number, dec: number, date: Date, lat: number, minAlt: number): { rises: Date | null; sets: Date | null; transit: Date; transitAlt: number; maxAltInWindow: number } {
    const decRad = dec * Math.PI / 180
    const latRad = lat * Math.PI / 180
    const jd = date.getTime() / 86400000 + 2440587.5
    const T = (jd - 2451545.0) / 36525.0
    let lst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + T * T * (0.000387933 - T / 38710000)
    lst = ((lst % 360) + 360) % 360
    const lstHours = lst / 15

    const haTransit = (ra - lstHours) * 15
    let transitOffsetHours = -haTransit / 15
    if (transitOffsetHours < -12) transitOffsetHours += 24
    if (transitOffsetHours > 12) transitOffsetHours -= 24
    const transit = new Date(date.getTime() + transitOffsetHours * 3600000)
    const transitAltRad = Math.asin(Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad))
    const transitAlt = transitAltRad * 180 / Math.PI

    const minAltRad = minAlt * Math.PI / 180
    const cosH0 = (Math.sin(minAltRad) - Math.sin(latRad) * Math.sin(decRad)) / (Math.cos(latRad) * Math.cos(decRad))

    let rises: Date | null = null
    let sets: Date | null = null

    if (cosH0 > 1) {
      rises = null
      sets = null
    } else if (cosH0 < -1) {
      rises = new Date(date.getTime() - 12 * 3600000)
      sets = new Date(date.getTime() + 12 * 3600000)
    } else {
      const H0Hours = (Math.acos(cosH0) * 180 / Math.PI) / 15
      rises = new Date(transit.getTime() - H0Hours * 3600000)
      sets = new Date(transit.getTime() + H0Hours * 3600000)
    }

    const startCoef = Math.max(0, Math.sin(minAltRad))
    const maxAltInWindow = Math.max(minAlt, transitAlt)

    return { rises, sets, transit, transitAlt, maxAltInWindow }
  }

  function scoreTarget(target: { ra: number; dec: number; mag: number }, date: Date, lat: number, minAlt: number): number {
    const coords = computeHorizontalCoords(target.ra, target.dec, date, lat)
    const { transitAlt, rises, sets } = computeVisibilityWindow(target.ra, target.dec, date, lat, minAlt)

    if (coords.alt < minAlt) {
      if (rises && rises.getTime() > date.getTime() && rises.getTime() - date.getTime() < 4 * 3600000) {
        const waitHours = (rises.getTime() - date.getTime()) / 3600000
        const waitPenalty = waitHours * 10
        let score = 50 - waitPenalty
        score += Math.max(0, transitAlt - 20) * 0.5
        score += (6 - Math.min(6, target.mag)) * 3
        return Math.max(0, score)
      }
      return 0
    }

    let score = 60
    score += (coords.alt - minAlt) * 0.8
    score += Math.max(0, transitAlt - 20) * 0.3
    score += (6 - Math.min(6, target.mag)) * 5

    const optimalAlt = 40
    const altPenalty = Math.abs(coords.alt - optimalAlt) * 0.3
    score -= altPenalty

    if (sets) {
      const minutesLeft = (sets.getTime() - date.getTime()) / 60000
      if (minutesLeft < 30) score -= 20
      else if (minutesLeft < 60) score -= 10
    }

    return Math.max(0, Math.min(100, score))
  }

  function generateObservationTargets(startDate: Date, lat: number, minAlt: number, maxMag: number): ObservationTarget[] {
    const targets: ObservationTarget[] = []

    for (const star of STARS) {
      if (star.mag > maxMag) continue
      const coords = computeHorizontalCoords(star.ra, star.dec, startDate, lat)
      const { riseAz, setAz, transitAlt, visible } = computeRiseSetAz(star.ra, star.dec, lat)
      const window = computeVisibilityWindow(star.ra, star.dec, startDate, lat, minAlt)
      const score = scoreTarget({ ra: star.ra, dec: star.dec, mag: star.mag }, startDate, lat, minAlt)

      let durationMinutes = 20
      if (star.mag < 1.0) durationMinutes = 25
      else if (star.mag < 2.0) durationMinutes = 20
      else durationMinutes = 15

      if (window.sets && window.rises) {
        const totalVisible = Math.min(4, (window.sets.getTime() - window.rises.getTime()) / 3600000)
        durationMinutes = Math.max(10, Math.min(30, Math.round(totalVisible * 60 / 8)))
      }

      let notes = ''
      if (!visible) notes = '该纬度不可见'
      else if (transitAlt < 20) notes = '中天高度较低，观测条件较差'
      else if (transitAlt > 70) notes = '接近天顶，易于观测'
      else if (coords.alt < minAlt && window.rises) {
        const waitMin = Math.round((window.rises.getTime() - startDate.getTime()) / 60000)
        notes = `约 ${waitMin} 分钟后升起`
      } else if (coords.alt >= minAlt) {
        notes = '当前可见'
      }

      targets.push({
        id: `star-${star.name}`,
        name: star.name,
        type: 'star',
        ra: star.ra,
        dec: star.dec,
        mag: star.mag,
        spectral: star.spectral,
        coords,
        riseAz,
        setAz,
        transitAlt,
        score,
        durationMinutes,
        notes,
      })
    }

    for (const constel of CONSTELLATIONS) {
      let avgRa = 0, avgDec = 0, minMag = 6
      for (const idx of constel.stars) {
        avgRa += STARS[idx].ra
        avgDec += STARS[idx].dec
        minMag = Math.min(minMag, STARS[idx].mag)
      }
      avgRa /= constel.stars.length
      avgDec /= constel.stars.length

      const coords = computeHorizontalCoords(avgRa, avgDec, startDate, lat)
      const { riseAz, setAz, transitAlt, visible } = computeRiseSetAz(avgRa, avgDec, lat)
      const score = scoreTarget({ ra: avgRa, dec: avgDec, mag: minMag }, startDate, lat, minAlt)

      let durationMinutes = 30
      if (constel.stars.length <= 3) durationMinutes = 20
      else if (constel.stars.length >= 6) durationMinutes = 40

      let notes = ''
      if (!visible) notes = '该纬度不可见'
      else if (transitAlt < 15) notes = '中天高度较低，部分星可能不可见'
      else if (transitAlt > 70) notes = '高悬天顶，观测条件极佳'
      else if (coords.alt < minAlt) notes = '位置较低，可能受遮挡'
      else notes = `包含 ${constel.stars.length} 颗亮星`

      targets.push({
        id: `const-${constel.name}`,
        name: constel.name,
        nameCn: constel.nameCn,
        type: 'constellation',
        ra: avgRa,
        dec: avgDec,
        mag: minMag,
        starIndices: [...constel.stars],
        coords,
        riseAz,
        setAz,
        transitAlt,
        score,
        durationMinutes,
        notes,
      })
    }

    return targets.sort((a, b) => b.score - a.score)
  }

  function buildSchedule(targets: ObservationTarget[], startDate: Date, durationHours: number, lat: number): ObservationScheduleItem[] {
    const schedule: ObservationScheduleItem[] = []
    const endTime = new Date(startDate.getTime() + durationHours * 3600000)
    let currentTime = new Date(startDate)
    let index = 0

    const eastTargets = targets.filter(t => {
      const coords = computeHorizontalCoords(t.ra, t.dec, currentTime, lat)
      const az = coords.az
      return az >= 45 && az <= 315 ? az >= 45 && az <= 135 : true
    })

    const sortedByAz = [...targets].sort((a, b) => {
      const ca = computeHorizontalCoords(a.ra, a.dec, currentTime, lat)
      const cb = computeHorizontalCoords(b.ra, b.dec, currentTime, lat)
      return ca.az - cb.az
    })

    const usedIds = new Set<string>()
    const ordered: ObservationTarget[] = []

    for (const t of sortedByAz) {
      if (t.score >= 20 && !usedIds.has(t.id)) {
        ordered.push(t)
        usedIds.add(t.id)
      }
    }

    for (const t of targets) {
      if (!usedIds.has(t.id) && t.score > 0) {
        ordered.push(t)
        usedIds.add(t.id)
      }
    }

    for (const target of ordered) {
      if (currentTime.getTime() >= endTime.getTime()) break

      const startTime = new Date(currentTime)
      let plannedMinutes = target.durationMinutes

      const coords = computeHorizontalCoords(target.ra, target.dec, startTime, lat)
      if (coords.alt < planMinAltitude.value) {
        const window = computeVisibilityWindow(target.ra, target.dec, startTime, lat, planMinAltitude.value)
        if (window.rises && window.rises.getTime() > startTime.getTime()) {
          if (window.rises.getTime() - startTime.getTime() > 1.5 * 3600000) continue
          currentTime = new Date(window.rises.getTime())
          if (currentTime.getTime() >= endTime.getTime()) break
        } else if (coords.alt < 0) {
          continue
        }
      }

      const actualStart = new Date(currentTime)
      const coordsAtStart = computeHorizontalCoords(target.ra, target.dec, actualStart, lat)
      const window = computeVisibilityWindow(target.ra, target.dec, actualStart, lat, planMinAltitude.value)

      if (window.sets) {
        const maxMinutes = Math.max(5, (window.sets.getTime() - actualStart.getTime()) / 60000 - 5)
        plannedMinutes = Math.min(plannedMinutes, Math.round(maxMinutes))
      }

      const plannedEnd = new Date(actualStart.getTime() + plannedMinutes * 60000)
      if (plannedEnd.getTime() > endTime.getTime()) {
        plannedMinutes = Math.round((endTime.getTime() - actualStart.getTime()) / 60000)
        if (plannedMinutes < 5) break
      }

      const finalEnd = new Date(actualStart.getTime() + plannedMinutes * 60000)

      const tips: string[] = []
      if (coordsAtStart.alt < 25) tips.push('目标较低，注意避开地平线遮挡')
      if (target.mag < 1.0) tips.push('亮星目标，肉眼极易识别')
      if (target.type === 'constellation') tips.push('建议先寻找最亮星，再辨认整体形状')
      if (window.transit && Math.abs(window.transit.getTime() - actualStart.getTime()) < 30 * 60000) {
        tips.push('接近中天，是最佳观测窗口')
      }
      if (target.spectral === 'M') tips.push('红色恒星，低倍镜下颜色显著')
      if (target.spectral === 'B' || target.spectral === 'O') tips.push('蓝白色高温恒星')

      const pad = (n: number) => n.toString().padStart(2, '0')
      const fmtTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

      schedule.push({
        index: index++,
        target,
        startTime: actualStart,
        endTime: finalEnd,
        startTimeStr: fmtTime(actualStart),
        endTimeStr: fmtTime(finalEnd),
        durationStr: `${plannedMinutes} 分钟`,
        altStart: Math.round(coordsAtStart.alt),
        azStart: azToCompass(coordsAtStart.az),
        tips,
      })

      currentTime = new Date(finalEnd.getTime() + 2 * 60000)
    }

    return schedule
  }

  function generateObservationPlan() {
    const startDate = new Date(viewDate.value)
    const lat = latitude.value
    const durationHours = planDurationHours.value
    const minAlt = planMinAltitude.value
    const maxMag = planMaxMagnitude.value

    const targets = generateObservationTargets(startDate, lat, minAlt, maxMag)
    const visibleTargets = targets.filter(t => t.score > 0)
    const schedule = buildSchedule(visibleTargets, startDate, durationHours, lat)

    const totalMinutes = schedule.reduce((sum, item) => {
      return sum + Math.round((item.endTime.getTime() - item.startTime.getTime()) / 60000)
    }, 0)

    const bestStart = schedule.length > 0 ? schedule[0].startTimeStr : '-'
    const bestEnd = schedule.length > 0 ? schedule[schedule.length - 1].endTimeStr : '-'
    const bestWindow = schedule.length > 0 ? `${bestStart} - ${bestEnd}` : '无合适窗口'

    let recommendation = ''
    if (schedule.length === 0) {
      recommendation = '当前时间段可见目标较少，建议调整时间或纬度后重试。'
    } else if (schedule.length <= 2) {
      recommendation = '观测目标较少，建议延长观测时长或放宽条件。'
    } else if (schedule.length >= 6) {
      recommendation = '观测内容丰富，建议按顺序执行，中途可适当休息。'
    } else {
      recommendation = '观测节奏适中，可从容欣赏每个目标。'
    }

    observationPlan.value = {
      generatedAt: new Date(),
      observerLat: lat,
      startTime: startDate,
      endTime: new Date(startDate.getTime() + durationHours * 3600000),
      totalDurationMinutes: totalMinutes,
      targets,
      schedule,
      summary: {
        totalTargets: targets.length,
        visibleTargets: visibleTargets.length,
        bestWindow,
        recommendation,
      },
    }
  }

  function focusScheduleTarget(item: ObservationScheduleItem) {
    viewDate.value = new Date(item.startTime)
    const t = item.target
    if (t.type === 'star') {
      const star = STARS.find(s => s.name === t.name)
      if (star) selectedStar.value = star
    } else if (t.starIndices && t.starIndices.length > 0) {
      selectedStar.value = STARS[t.starIndices[0]]
    }
  }

  return {
    viewDate, zoom, panX, panY, showLabels, showConstLines, showGrid,
    selectedStar, searchQuery, latitude, localSiderealTime, filteredStars,
    observationPlan, planDurationHours, planMinAltitude, planMaxMagnitude,
    projectStar, starRadius, spectralColor, selectStar,
    computeHorizontalCoords, generateObservationPlan, focusScheduleTarget,
    STARS, CONSTELLATIONS
  }
})
