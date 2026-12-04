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

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

/**
 * Nguồn nền bản đồ theo thứ tự ưu tiên. Một số nhà mạng không phân giải được
 * tile.openstreetmap.org (ví dụ DNS của VNPT), nên khi nguồn đầu lỗi mà chưa
 * tải được ô nào thì chuyển sang máy chủ OpenStreetMap Đức, cùng dữ liệu và
 * kiểu bản đồ.
 */
const TILE_SOURCES = [
  {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: { maxZoom: 19, attribution: OSM_ATTRIBUTION },
  },
  {
    url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    options: { maxZoom: 19, attribution: OSM_ATTRIBUTION },
  },
] as const

/** Số ô lỗi liên tiếp (khi chưa ô nào tải được) thì coi nguồn đó không dùng được. */
const FAILURES_BEFORE_FALLBACK = 3

/**
 * Gắn nền bản đồ vào `map`, tự chuyển nguồn dự phòng khi nguồn đang dùng không
 * tải được. `onUnavailable` chạy khi mọi nguồn đều lỗi.
 */
export function addBaseTiles(
  leaflet: typeof Leaflet,
  map: Leaflet.Map,
  onUnavailable: () => void,
) {
  let index = 0
  let layer: Leaflet.TileLayer | null = null
  const use = (next: number) => {
    layer?.remove()
    index = next
    const { url, options } = TILE_SOURCES[next]
    let loaded = false
    let failures = 0
    const current = leaflet.tileLayer(url, options)
    current.on('tileload', () => {
      loaded = true
    })
    current.on('tileerror', () => {
      if (loaded || current !== layer) return
      failures += 1
      if (failures < FAILURES_BEFORE_FALLBACK) return
      if (index + 1 < TILE_SOURCES.length) use(index + 1)
      else onUnavailable()
    })
    layer = current.addTo(map)
  }
  use(0)
}
