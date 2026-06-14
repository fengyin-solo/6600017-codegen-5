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

export interface ObservationTarget {
  star: Star
  constellation: string
  constellationCn: string
  riseTime: number   // timestamp ms, when alt crosses 15°
  transitTime: number // timestamp ms, when alt is max
  setTime: number    // timestamp ms, when alt drops below 15°
  maxAlt: number     // maximum altitude in degrees
}

export interface ObservationPlan {
  anchorDate: Date   // reference anchor (date's noon used as window start)
  latitude: number
  targets: ObservationTarget[]
}
