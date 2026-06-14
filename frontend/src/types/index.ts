export interface Star {
  name: string
  ra: number   // right ascension in hours (0-24)
  dec: number  // declination in degrees (-90 to +90)
  mag: number  // apparent magnitude (lower = brighter)
  spectral: string
}

export interface Constellation {
  name: string
  nameCn: string
  stars: number[]  // indices into star array
  lines: [number, number][]  // pairs of star indices
}

export interface HorizontalCoords {
  alt: number  // altitude in degrees
  az: number   // azimuth in degrees (0 = north, 90 = east)
}

export interface ObservationTarget {
  id: string
  name: string
  nameCn?: string
  type: 'star' | 'constellation'
  ra: number
  dec: number
  mag: number
  spectral?: string
  starIndices?: number[]
  coords: HorizontalCoords
  riseAz: number
  setAz: number
  transitAlt: number
  score: number
  durationMinutes: number
  notes: string
}

export interface ObservationScheduleItem {
  index: number
  target: ObservationTarget
  startTime: Date
  endTime: Date
  startTimeStr: string
  endTimeStr: string
  durationStr: string
  altStart: number
  azStart: string
  tips: string[]
}

export interface ObservationPlan {
  generatedAt: Date
  observerLat: number
  startTime: Date
  endTime: Date
  totalDurationMinutes: number
  targets: ObservationTarget[]
  schedule: ObservationScheduleItem[]
  summary: {
    totalTargets: number
    visibleTargets: number
    bestWindow: string
    recommendation: string
  }
}
