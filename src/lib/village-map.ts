import type * as Leaflet from 'leaflet'

export type MapPosition = [latitude: number, longitude: number]

export const VILLAGE_CENTER: MapPosition = [20.9758, 105.9122]

export function isMapPosition(value: unknown): value is MapPosition {
  if (!Array.isArray(value) || value.length !== 2) return false
  const [latitude, longitude] = value as Array<unknown>
  return (
    typeof latitude === 'number' &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    longitude >= -180 &&
    longitude <= 180
  )
}

export function openStreetMapTiles(leaflet: typeof Leaflet) {
  return leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  })
}
