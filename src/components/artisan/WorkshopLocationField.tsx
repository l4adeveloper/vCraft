import { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  MAX_LOCATION_QUERY_LENGTH,
  MIN_LOCATION_QUERY_LENGTH,
} from '#/lib/artisan'
import { openStreetMapTiles, VILLAGE_CENTER } from '#/lib/village-map'
import type {
  WorkshopLocation,
  WorkshopLocationSuggestion,
} from '#/lib/artisan'
import type { MapPosition } from '#/lib/village-map'
import type * as Leaflet from 'leaflet'
import type { Map as LeafletMap } from 'leaflet'

const LOCATION_SEARCH_DEBOUNCE_MS = 1000

type SearchState = 'idle' | 'loading' | 'ready' | 'error'

interface LocationFieldProps {
  location: WorkshopLocation | null
  onChange: (location: WorkshopLocation | null) => void
}

export function WorkshopLocationField({
  location,
  onChange,
}: LocationFieldProps) {
  const inputId = useId()
  const searchInput = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [composing, setComposing] = useState(false)
  const [searchState, setSearchState] = useState<SearchState>('idle')
  const [suggestions, setSuggestions] = useState<
    Array<WorkshopLocationSuggestion>
  >([])
  const [attempt, setAttempt] = useState(0)
  const [lastMatch, setLastMatch] = useState<MapPosition | null>(null)
  const [mapCenter, setMapCenter] = useState<MapPosition | null>(null)

  useEffect(() => {
    const text = query.trim()
    if (composing || text.length < MIN_LOCATION_QUERY_LENGTH) return
    const controller = new AbortController()

    const timer = window.setTimeout(async () => {
      setSearchState('loading')
      try {
        const response = await fetch('/api/artisan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'search-location', data: text }),
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('Location search failed')
        const matches =
          (await response.json()) as Array<WorkshopLocationSuggestion>
        if (controller.signal.aborted) return
        setSuggestions(matches)
        setSearchState('ready')
        const match = matches.at(0)
        if (match) {
          setLastMatch(match.position)
          setMapCenter((center) => center && match.position)
        }
      } catch {
        if (!controller.signal.aborted) setSearchState('error')
      }
    }, LOCATION_SEARCH_DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, composing, attempt])

  function selectSuggestion(suggestion: WorkshopLocationSuggestion) {
    onChange(suggestion)
    setLastMatch(suggestion.position)
    setMapCenter((center) => center && suggestion.position)
    setQuery('')
    setSuggestions([])
    setSearchState('idle')
    searchInput.current?.focus()
  }

  const pickOnMap = useCallback(
    (position: MapPosition) => onChange({ position, address: null }),
    [onChange],
  )

  return (
    <fieldset className="workshop-location">
      <legend>Vị trí xưởng</legend>
      <div className="field">
        <label htmlFor={inputId}>Tìm địa chỉ hoặc địa danh</label>
        <input
          ref={searchInput}
          id={inputId}
          type="search"
          value={query}
          autoComplete="off"
          maxLength={MAX_LOCATION_QUERY_LENGTH}
          placeholder="Ví dụ: Chợ gốm Bát Tràng"
          aria-describedby={`${inputId}-hint`}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onChange={(event) => {
            setQuery(event.currentTarget.value)
            setSuggestions([])
            setSearchState('idle')
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            const match = suggestions.at(0)
            if (match) selectSuggestion(match)
          }}
        />
        <small id={`${inputId}-hint`}>
          Vị trí sẽ hiện trên bản đồ làng nghề khi bạn lưu hồ sơ
        </small>
      </div>

      {searchState === 'loading' && <p role="status">Đang tìm địa chỉ…</p>}
      {searchState === 'ready' && !suggestions.length && (
        <p role="status">
          Không tìm thấy địa chỉ này. Bạn có thể ghim vị trí trên bản đồ
        </p>
      )}
      {searchState === 'error' && (
        <div className="workshop-location__actions">
          <p role="status">
            Chưa tìm được địa chỉ. Thử lại hoặc chọn trên bản đồ
          </p>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setSearchState('idle')
              setAttempt((value) => value + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      )}
      {suggestions.length > 0 && (
        <div>
          <p className="sr-only" role="status">
            {suggestions.length} địa chỉ gợi ý
          </p>
          <ul
            className="workshop-location__suggestions"
            aria-label="Địa chỉ gợi ý"
          >
            {suggestions.map((suggestion) => (
              <li key={suggestion.address}>
                <button
                  type="button"
                  onClick={() => selectSuggestion(suggestion)}
                >
                  {suggestion.address}
                </button>
              </li>
            ))}
          </ul>
          <small>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              © OpenStreetMap
            </a>
          </small>
        </div>
      )}

      <div className="workshop-location__actions">
        <button
          className="btn btn--ghost btn--small"
          type="button"
          aria-expanded={mapCenter !== null}
          aria-controls={`${inputId}-map`}
          onClick={() =>
            setMapCenter(
              mapCenter
                ? null
                : (lastMatch ?? location?.position ?? VILLAGE_CENTER),
            )
          }
        >
          {mapCenter ? 'Đóng bản đồ' : 'Chọn trên bản đồ'}
        </button>
      </div>
      <div id={`${inputId}-map`} hidden={!mapCenter}>
        {mapCenter && (
          <WorkshopPinMap
            center={mapCenter}
            position={location?.position}
            onPick={pickOnMap}
          />
        )}
      </div>
      {location && (
        <div className="workshop-location__selection">
          <p role="status">
            <strong>Vị trí đã chọn</strong>
            <span>
              {location.address ??
                location.position.map((value) => value.toFixed(6)).join(', ')}
            </span>
          </p>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              onChange(null)
              searchInput.current?.focus()
            }}
          >
            Bỏ ghim
          </button>
        </div>
      )}
    </fieldset>
  )
}

function WorkshopPinMap({
  center,
  position,
  onPick,
}: {
  center: MapPosition
  position?: MapPosition
  onPick: (position: MapPosition) => void
}) {
  const canvas = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const leaflet = useRef<typeof Leaflet | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  const [tilesFailed, setTilesFailed] = useState(false)

  const pick = useCallback(
    (latitude: number, longitude: number) => {
      if (canvas.current?.closest('fieldset:disabled')) return
      onPick([Number(latitude.toFixed(6)), Number(longitude.toFixed(6))])
    },
    [onPick],
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
      .then(([L]) => {
        if (cancelled || !canvas.current) return
        const instance = L.map(canvas.current, {
          scrollWheelZoom: false,
          doubleClickZoom: false,
        })
        map.current = instance
        leaflet.current = L
        const tiles = openStreetMapTiles(L).addTo(instance)
        tiles.on('tileerror', () => setTilesFailed(true))
        instance.attributionControl.setPrefix(false)
        instance.zoomControl
          .getContainer()
          ?.querySelector('.leaflet-control-zoom-in')
          ?.setAttribute('aria-label', 'Phóng to')
        instance.zoomControl
          .getContainer()
          ?.querySelector('.leaflet-control-zoom-out')
          ?.setAttribute('aria-label', 'Thu nhỏ')
        instance.on('click', ({ latlng }) => {
          const { lat, lng } = instance.wrapLatLng(latlng)
          pick(lat, lng)
        })
        setState('ready')
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })

    return () => {
      cancelled = true
      map.current?.remove()
      map.current = null
    }
  }, [retry, pick])

  useEffect(() => {
    if (state === 'ready') map.current?.setView(center, 17)
  }, [center, state])

  useEffect(() => {
    if (state !== 'ready' || !map.current || !leaflet.current || !position)
      return
    const marker = leaflet.current
      .circleMarker(position, {
        className: 'workshop-pin-map__marker',
        radius: 9,
        interactive: false,
        fillOpacity: 1,
      })
      .addTo(map.current)
    return () => {
      marker.remove()
    }
  }, [position, state])

  return (
    <div className="workshop-pin-map">
      <div className="workshop-pin-map__frame">
        <div
          className="workshop-pin-map__canvas"
          ref={canvas}
          role="application"
          aria-label="Bản đồ chọn vị trí xưởng"
        />
        {state === 'ready' ? (
          <span className="workshop-pin-map__crosshair" aria-hidden="true" />
        ) : (
          <div className="workshop-pin-map__status">
            {state === 'loading' ? (
              <p role="status">Đang tải bản đồ…</p>
            ) : (
              <>
                <p role="status">Không tải được bản đồ</p>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setState('loading')
                    setTilesFailed(false)
                    setRetry(retry + 1)
                  }}
                >
                  Thử lại
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {state === 'ready' && (
        <div className="workshop-location__actions">
          <small>
            {tilesFailed
              ? 'Một số ô bản đồ chưa tải được'
              : 'Chạm bản đồ để ghim hoặc di chuyển bản đồ đến vị trí xưởng'}
          </small>
          <button
            className="btn btn--ghost btn--small"
            type="button"
            onClick={() => {
              const instance = map.current
              if (!instance) return
              const { lat, lng } = instance.wrapLatLng(instance.getCenter())
              pick(lat, lng)
            }}
          >
            Ghim tại tâm bản đồ
          </button>
        </div>
      )}
    </div>
  )
}
