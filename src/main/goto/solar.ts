import SunCalc from 'suncalc'

export interface SunCoords {
  ra: number
  dec: number
  altitude: number
  azimuth: number
  mountRa?: number
  mountDec?: number
  slewing?: boolean
  tracking?: boolean
}

/**
 * Calculates Solar RA/Dec with better precision for mount GoTo.
 * Formulas optimized for low-precision solar positioning (0.01 deg error max).
 */
export function getSunCoords(lat: number, lon: number): SunCoords {
  const now = new Date()
  
  // 1. Get Alt/Az (very reliable with SunCalc)
  const pos = SunCalc.getPosition(now, lat, lon)
  const altitudeDeg = pos.altitude * (180 / Math.PI)
  const azimuthDeg = (pos.azimuth * (180 / Math.PI) + 180) % 360

  // 2. Solar RA/Dec calculation (High precision J2000 approximation)
  // Ref: Astronomical Almanac / Jean Meeus
  // J2000 epoch is 2451545.0 (2000-01-01 12:00:00 UTC)
  const JD = (now.getTime() / 86400000) + 2440587.5
  const d = JD - 2451545.0
  
  const rad = Math.PI / 180
  const L = (280.460 + 0.9856474 * d) % 360 // Mean longitude
  const g = (357.528 + 0.9856003 * d) % 360 // Mean anomaly
  
  const lambda = L + 1.915 * Math.sin(g * rad) + 0.020 * Math.sin(2 * g * rad)
  const epsilon = 23.439 - 0.0000004 * d // Obliquity of ecliptic
  
  let alpha = Math.atan2(Math.cos(epsilon * rad) * Math.sin(lambda * rad), Math.cos(lambda * rad)) / rad
  const delta = Math.asin(Math.sin(epsilon * rad) * Math.sin(lambda * rad)) / rad
  
  // Normalize RA to 0..360 deg then to hours
  const raHours = ((alpha + 360) % 360) / 15
  
  return {
    ra: raHours,
    dec: delta,
    altitude: altitudeDeg,
    azimuth: azimuthDeg,
  }
}
