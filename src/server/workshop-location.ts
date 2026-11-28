import {
  MAX_LOCATION_QUERY_LENGTH,
  MAX_WORKSHOP_ADDRESS_LENGTH,
  MIN_LOCATION_QUERY_LENGTH,
} from '#/lib/artisan'
import { isMapPosition, VILLAGE_CENTER } from '#/lib/village-map'
import { cleanText, record, reply } from './http'
import type { WorkshopLocationSuggestion } from '#/lib/artisan'

type Suggestions = Array<WorkshopLocationSuggestion>

const cache = new Map<string, { suggestions: Suggestions; expires: number }>()
let nextSearch = 0

function readSuggestion(feature: unknown): WorkshopLocationSuggestion | null {
  if (
    !record(feature) ||
    !record(feature.geometry) ||
    !record(feature.properties)
  )
    return null
  const { coordinates, type } = feature.geometry
  if (
    type !== 'Point' ||
    !Array.isArray(coordinates) ||
    coordinates.length !== 2
  )
    return null

  const position: unknown = [coordinates[1], coordinates[0]]
  if (!isMapPosition(position)) return null
  const { name, housenumber, street, locality, district, city, county, state } =
    feature.properties
  const streetAddress = [housenumber, street]
    .filter((part): part is string => typeof part === 'string')
    .join(' ')
  const parts = [name, streetAddress, locality, district, city, county, state]
    .map((part) => cleanText(part, 1, MAX_WORKSHOP_ADDRESS_LENGTH))
    .filter(Boolean)
  const address = Array.from(new Set(parts))
    .join(', ')
    .slice(0, MAX_WORKSHOP_ADDRESS_LENGTH)
  return address ? { position, address } : null
}

export async function searchWorkshopLocations(value: unknown) {
  const query = cleanText(
    value,
    MIN_LOCATION_QUERY_LENGTH,
    MAX_LOCATION_QUERY_LENGTH,
  )
  if (!query) return reply({}, 400)

  const now = Date.now()
  const key = query.replace(/\s+/g, ' ').toLowerCase()
  const cached = cache.get(key)
  if (cached && cached.expires > now) return reply(cached.suggestions)
  if (now < nextSearch) return reply({}, 429)
  nextSearch = now + 1000

  try {
    const endpoint = new URL(
      process.env.VCRAFT_GEOCODER_URL || 'https://photon.komoot.io/api/',
    )
    const [latitude, longitude] = VILLAGE_CENTER
    endpoint.searchParams.set('q', query)
    endpoint.searchParams.set('limit', '5')
    endpoint.searchParams.set('countrycode', 'VN')
    endpoint.searchParams.set('lat', String(latitude))
    endpoint.searchParams.set('lon', String(longitude))
    endpoint.searchParams.set('zoom', '12')
    const response = await fetch(endpoint, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'vCraft workshop map',
      },
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return reply({}, 502)
    const result: unknown = await response.json()
    if (!record(result) || !Array.isArray(result.features))
      return reply({}, 502)

    const suggestions: Suggestions = []
    for (const feature of result.features.slice(0, 5) as Array<unknown>) {
      const suggestion = readSuggestion(feature)
      if (
        suggestion &&
        !suggestions.some((item) => item.address === suggestion.address)
      )
        suggestions.push(suggestion)
    }
    const oldest = cache.keys().next().value
    if (cache.size >= 100 && oldest !== undefined) cache.delete(oldest)
    cache.set(key, { suggestions, expires: now + 5 * 60_000 })
    return reply(suggestions)
  } catch {
    return reply({}, 502)
  }
}
