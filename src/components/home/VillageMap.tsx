import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { Link } from '@tanstack/react-router'
import type * as LeafletModule from 'leaflet'
import type { Map as LeafletMap, Marker } from 'leaflet'
import { ArrowUpRight, Close } from '#/components/ui/Icon'
import { Photo } from '#/components/ui/Photo'
import { Reveal } from '#/components/ui/Reveal'
import { SectionTitle } from '#/components/ui/SectionTitle'
import { WheelMark } from '#/components/ui/WheelMark'
import { getArtisan, visitStatusLabel, workshops } from '#/data'
import { cx, pad2 } from '#/lib/format'
import { DUR, EASE_OUT } from '#/lib/motion'
import { openStreetMapTiles, VILLAGE_CENTER } from '#/lib/village-map'
import {
  formatWorkshopHours,
  isWorkshopOpen,
  vietnamVisitTime,
} from '#/lib/workshop-hours'
import { listPublicWorkshopLocations } from '#/server/artisan'
import { useExplore } from '#/state/explore'
import type { VisitStatus, Workshop } from '#/data/types'
import type { PublicWorkshopLocation } from '#/lib/artisan'

type Leaflet = typeof LeafletModule
type LoadState = 'idle' | 'loading' | 'ready' | 'error'

type WorkshopOnMap = Workshop | (PublicWorkshopLocation & { isDemo: false })
type MapWorkshop = WorkshopOnMap & { currentStatus: VisitStatus | null }

const VISIBLE_WORKSHOP_ROWS = 4

function normalizeWorkshopName(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .trim()
    .replace(/\s+/g, ' ')
}

function workshopStatus(
  workshop: WorkshopOnMap,
  openIds: ReadonlySet<string>,
): VisitStatus | null {
  if (workshop.isDemo) return workshop.visitStatus
  if (!workshop.openingHours) return null
  if (workshop.openingHours.appointmentOnly) return 'appointment'
  return openIds.has(workshop.id) ? 'open' : 'closed'
}

function statusLabel(status: VisitStatus, isDemo: boolean) {
  return !isDemo && status === 'closed'
    ? 'Ngoài giờ đón khách'
    : visitStatusLabel[status]
}

function matchesFilters(
  workshop: MapWorkshop,
  onlyOpen: boolean,
  onlyExperience: boolean,
) {
  return (
    (!onlyOpen || workshop.currentStatus === 'open') &&
    (!onlyExperience || (workshop.isDemo && workshop.hasExperience))
  )
}

export function VillageMap() {
  const { selectedWorkshopId, selectWorkshop, open } = useExplore()
  const searchId = useId()
  const [search, setSearch] = useState('')
  const [onlyOpen, setOnlyOpen] = useState(false)
  const [onlyExperience, setOnlyExperience] = useState(false)
  const [state, setState] = useState<LoadState>('idle')
  const [attempt, setAttempt] = useState(0)
  const [tilesFailed, setTilesFailed] = useState(false)
  const [published, setPublished] = useState<Array<PublicWorkshopLocation>>([])
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set())
  const [locationsFailed, setLocationsFailed] = useState(false)
  const [locationsAttempt, setLocationsAttempt] = useState(0)

  const section = useRef<HTMLElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const leaflet = useRef<Leaflet | null>(null)
  const map = useRef<LeafletMap | null>(null)
  const fittedLocations = useRef(false)
  const markers = useRef(new Map<string, Marker>())
  const near = useInView(section, { once: true, margin: '600px 0px' })

  const mapWorkshops = useMemo(() => {
    const all: Array<WorkshopOnMap> = [
      ...published.map((workshop) => ({ ...workshop, isDemo: false as const })),
      ...workshops,
    ]
    return all.map((workshop, index) => ({
      ...workshop,
      number: index + 1,
      currentStatus: workshopStatus(workshop, openIds),
      hoursLabel: workshop.isDemo
        ? workshop.hours
        : formatWorkshopHours(workshop.openingHours),
    }))
  }, [published, openIds])
  const searchName = normalizeWorkshopName(search)
  const visible = useMemo(
    () =>
      mapWorkshops.filter(
        (workshop) =>
          matchesFilters(workshop, onlyOpen, onlyExperience) &&
          normalizeWorkshopName(workshop.name).includes(searchName),
      ),
    [mapWorkshops, onlyOpen, onlyExperience, searchName],
  )
  const scrollable = visible.length > VISIBLE_WORKSHOP_ROWS
  const selected =
    visible.find((workshop) => workshop.id === selectedWorkshopId) ?? null
  const selectedId = selected?.id ?? null

  useLayoutEffect(() => {
    const list = results.current
    if (!scrollable || !list) return

    const firstIds = new Set(
      visible.slice(0, VISIBLE_WORKSHOP_ROWS).map(({ id }) => id),
    )
    const rows = Array.from(list.children).filter((row) =>
      firstIds.has(row.getAttribute('data-workshop-id') ?? ''),
    )
    const resize = () => {
      const height = rows.reduce(
        (sum, row) => sum + row.getBoundingClientRect().height,
        0,
      )
      list.style.setProperty('max-block-size', `${Math.ceil(height)}px`)
    }
    const observer = new ResizeObserver(resize)
    rows.forEach((row) => observer.observe(row))
    resize()
    return () => {
      observer.disconnect()
      list.style.removeProperty('max-block-size')
    }
  }, [scrollable, visible])

  useEffect(() => {
    const list = results.current
    if (!scrollable || !selectedId || !list) return
    const row = list.querySelector('.place[aria-pressed="true"]')?.closest('li')
    if (!row) return
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop
    else if (
      row.offsetTop + row.offsetHeight >
      list.scrollTop + list.clientHeight
    ) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight
    }
  }, [scrollable, selectedId])

  useEffect(() => {
    const scheduled = published.filter(
      ({ openingHours }) => openingHours && !openingHours.appointmentOnly,
    )
    if (!scheduled.length) return
    let timer: number | undefined
    function refresh() {
      window.clearTimeout(timer)
      const now = Date.now()
      const localTime = vietnamVisitTime(now)
      const openWorkshops = scheduled.filter(({ openingHours }) =>
        isWorkshopOpen(openingHours, localTime),
      )
      setOpenIds((current) =>
        openWorkshops.length === current.size &&
        openWorkshops.every(({ id }) => current.has(id))
          ? current
          : new Set(openWorkshops.map(({ id }) => id)),
      )
      timer = window.setTimeout(refresh, 60_000 - (now % 60_000))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [published])

  useEffect(() => {
    if (!near) return
    let cancelled = false
    listPublicWorkshopLocations()
      .then((locations) => {
        if (cancelled) return
        setPublished(locations)
        setLocationsFailed(false)
      })
      .catch(() => {
        if (!cancelled) setLocationsFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [near, locationsAttempt])

  // Xưởng được chọn từ nơi khác (hồ sơ nghệ nhân, tác phẩm) mà đang bị bộ lọc
  // che thì bỏ lọc để nó hiện ra.
  useEffect(() => {
    if (selectedWorkshopId && !selectedId) {
      const workshop = mapWorkshops.find(({ id }) => id === selectedWorkshopId)
      if (workshop && !workshop.isDemo) {
        selectWorkshop(null)
        return
      }
      setOnlyOpen(false)
      setOnlyExperience(false)
      if (
        workshop &&
        !normalizeWorkshopName(workshop.name).includes(searchName)
      )
        setSearch('')
    }
  }, [mapWorkshops, searchName, selectedWorkshopId, selectedId, selectWorkshop])

  // Tải Leaflet khi phần bản đồ sắp vào màn hình.
  useEffect(() => {
    if (!near || map.current) return
    let cancelled = false
    setState('loading')
    Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
      .then(([L]) => {
        if (cancelled || !canvas.current || map.current) return
        const instance = L.map(canvas.current, {
          center: VILLAGE_CENTER,
          zoom: 16,
          // Giữ thao tác cuộn trang tự nhiên: thu phóng bằng nút hoặc chụm tay.
          scrollWheelZoom: false,
        })
        const tiles = openStreetMapTiles(L)
        tiles.on('tileerror', () => setTilesFailed(true))
        tiles.addTo(instance)
        instance.attributionControl.setPrefix(false)
        leaflet.current = L
        map.current = instance
        setState('ready')
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [near, attempt])

  useEffect(
    () => () => {
      map.current?.remove()
      map.current = null
    },
    [],
  )

  useEffect(() => {
    const instance = map.current
    if (
      state !== 'ready' ||
      !instance ||
      !published.length ||
      fittedLocations.current
    )
      return
    fittedLocations.current = true
    if (!selectedId) {
      instance.fitBounds(
        mapWorkshops.map((workshop) => workshop.position),
        { maxZoom: 16, padding: [24, 24] },
      )
    }
  }, [state, mapWorkshops, published.length, selectedId])

  // Đồng bộ pin với danh sách đang lọc.
  useEffect(() => {
    const L = leaflet.current
    const instance = map.current
    if (state !== 'ready' || !L || !instance) return
    const current = markers.current
    current.forEach((marker) => marker.remove())
    current.clear()
    visible.forEach((workshop) => {
      const marker = L.marker(workshop.position, {
        icon: L.divIcon({
          className: 'pin',
          html: `<span><b>${workshop.number}</b></span>`,
          iconSize: [40, 48],
          iconAnchor: [20, 48],
        }),
        title: workshop.name,
        alt: `Xưởng ${workshop.name}`,
        keyboard: true,
      })
      marker.on('click', () => selectWorkshop(workshop.id))
      marker.addTo(instance)
      current.set(workshop.id, marker)
    })
  }, [state, visible, selectWorkshop])

  // Đồng bộ lựa chọn: nhấn mạnh pin và đưa xưởng vào giữa bản đồ.
  useEffect(() => {
    const instance = map.current
    if (state !== 'ready' || !instance) return
    markers.current.forEach((marker, id) => {
      marker.getElement()?.classList.toggle('is-selected', id === selectedId)
      marker.setZIndexOffset(id === selectedId ? 1000 : 0)
    })
    if (selected) {
      instance.setView(selected.position, Math.max(instance.getZoom(), 16), {
        animate: true,
        duration: 0.6,
      })
    }
  }, [state, selected, selectedId, visible])

  const toggle = (which: 'open' | 'experience') => {
    const nextOpen = which === 'open' ? !onlyOpen : onlyOpen
    const nextExperience =
      which === 'experience' ? !onlyExperience : onlyExperience
    setOnlyOpen(nextOpen)
    setOnlyExperience(nextExperience)
    if (results.current) results.current.scrollTop = 0
    const stillVisible = mapWorkshops.some(
      (workshop) =>
        workshop.id === selectedWorkshopId &&
        matchesFilters(workshop, nextOpen, nextExperience),
    )
    if (!stillVisible) selectWorkshop(null)
  }

  function searchWorkshops(value: string) {
    setSearch(value)
    if (results.current) results.current.scrollTop = 0
    if (
      selected &&
      !normalizeWorkshopName(selected.name).includes(
        normalizeWorkshopName(value),
      )
    ) {
      selectWorkshop(null)
    }
  }

  const selectedArtisan = selected?.isDemo
    ? getArtisan(selected.artisanId)
    : undefined

  return (
    <section
      className="village"
      id="map"
      ref={section}
      aria-labelledby="village-title"
    >
      <div className="shell">
        <header className="village__head">
          <SectionTitle
            id="village-title"
            eyebrow="Bản đồ làng nghề"
            lines={[
              <>Ghé một xưởng</>,
              <>
                <em>đang đỏ lửa</em>
              </>,
            ]}
          />
          <Reveal delay={0.1} className="village__tools">
            <div className="toggles" role="group" aria-label="Lọc xưởng">
              <button
                type="button"
                className={cx('toggle', onlyOpen && 'is-on')}
                aria-pressed={onlyOpen}
                onClick={() => toggle('open')}
              >
                <i aria-hidden="true" />
                Đang đón khách
              </button>
              <button
                type="button"
                className={cx('toggle', onlyExperience && 'is-on')}
                aria-pressed={onlyExperience}
                onClick={() => toggle('experience')}
              >
                <i aria-hidden="true" />
                Có trải nghiệm làm gốm
              </button>
            </div>
            <p className="village__note">
              Các xưởng có nhãn Minh họa dùng vị trí và giờ mở cửa mẫu
            </p>
          </Reveal>
        </header>

        <div className="village__grid">
          <div className="village__map">
            <div
              className="village__canvas"
              ref={canvas}
              role="application"
              aria-label="Bản đồ các xưởng gốm quanh Bát Tràng"
            />
            {state === 'idle' || state === 'loading' ? (
              <div className="village__state" role="status">
                <WheelMark spin />
                <p>Đang tải bản đồ…</p>
              </div>
            ) : null}
            {state === 'error' ? (
              <div className="village__state" role="alert">
                <p>
                  Không tải được bản đồ. Danh sách xưởng bên cạnh vẫn dùng được
                </p>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => setAttempt((value) => value + 1)}
                >
                  Thử lại
                </button>
              </div>
            ) : null}
            {state === 'ready' && tilesFailed ? (
              <p className="village__tiles" role="status">
                Một số ô nền bản đồ chưa tải được. Vị trí các xưởng vẫn hiển thị
              </p>
            ) : null}

            <AnimatePresence>
              {selected ? (
                <motion.article
                  key={selected.id}
                  className={cx(
                    'place-card',
                    !selected.isDemo && 'place-card--published',
                  )}
                  aria-label={`Thông tin ${selected.name}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  transition={{ duration: DUR.swap, ease: EASE_OUT }}
                >
                  {selected.isDemo && (
                    <div className="place-card__photo">
                      <Photo image={selected.image} />
                    </div>
                  )}
                  <div className="place-card__body">
                    {selected.currentStatus && (
                      <p
                        className={cx(
                          'status',
                          `status--${selected.currentStatus}`,
                        )}
                      >
                        {statusLabel(selected.currentStatus, selected.isDemo)}
                        {selected.isDemo && ' · Minh họa'}
                      </p>
                    )}
                    <h3>{selected.name}</h3>
                    {selected.isDemo ? (
                      <>
                        <p className="place-card__hours">
                          {selected.hoursLabel}
                        </p>
                        <ul>
                          {selected.experiences.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <>
                        {selected.address && <p>{selected.address}</p>}
                        {selected.hoursLabel && (
                          <p className="place-card__hours">
                            {selected.hoursLabel}
                          </p>
                        )}
                        <div className="place-card__actions">
                          <Link
                            className="btn btn--primary btn--small"
                            to="/products"
                            search={{ workshop: selected.id }}
                          >
                            Xem sản phẩm
                          </Link>
                          <a
                            className="link-arrow"
                            href={`https://www.openstreetmap.org/?mlat=${selected.position[0]}&mlon=${selected.position[1]}#map=18/${selected.position.join('/')}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Mở trên OpenStreetMap <ArrowUpRight size={16} />
                          </a>
                        </div>
                      </>
                    )}
                    {selectedArtisan ? (
                      <button
                        type="button"
                        className="link-arrow"
                        onClick={() =>
                          open({ type: 'artisan', id: selectedArtisan.id })
                        }
                      >
                        Hồ sơ {selectedArtisan.name}
                        <ArrowUpRight size={16} />
                      </button>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="icon-button place-card__close"
                    aria-label="Đóng thông tin xưởng"
                    onClick={() => selectWorkshop(null)}
                  >
                    <Close size={18} />
                  </button>
                </motion.article>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="village__list">
            <div className="field village__search">
              <label htmlFor={searchId}>Tìm theo tên xưởng</label>
              <input
                id={searchId}
                type="search"
                value={search}
                onChange={(event) => searchWorkshops(event.currentTarget.value)}
              />
            </div>
            <p className="village__count" role="status">
              {visible.length} / {mapWorkshops.length} xưởng
            </p>
            {locationsFailed && (
              <div className="village__note" role="status">
                Chưa tải được vị trí do các xưởng cung cấp{' '}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setLocationsAttempt(locationsAttempt + 1)}
                >
                  Thử lại
                </button>
              </div>
            )}
            {visible.length === 0 ? (
              <div className="empty">
                <p>
                  {searchName
                    ? 'Không tìm thấy xưởng phù hợp'
                    : 'Không có xưởng nào khớp với bộ lọc đang chọn'}
                </p>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setOnlyOpen(false)
                    setOnlyExperience(false)
                    setSearch('')
                    document.getElementById(searchId)?.focus()
                  }}
                >
                  Bỏ bộ lọc
                </button>
              </div>
            ) : (
              <ul
                ref={results}
                className={cx(
                  'village__results',
                  scrollable && 'village__results--scrollable',
                )}
                tabIndex={scrollable ? 0 : undefined}
                aria-label="Danh sách xưởng"
              >
                {visible.map((workshop) => {
                  const active = workshop.id === selectedId
                  return (
                    <li key={workshop.id} data-workshop-id={workshop.id}>
                      <button
                        type="button"
                        className={cx('place', active && 'is-selected')}
                        aria-pressed={active}
                        onClick={() =>
                          selectWorkshop(active ? null : workshop.id)
                        }
                      >
                        <span className="place__no">
                          {pad2(workshop.number)}
                        </span>
                        <span className="place__main">
                          <span className="place__name">{workshop.name}</span>
                          {workshop.isDemo ? (
                            <span className="place__line">
                              {workshop.tagline}
                            </span>
                          ) : (
                            <span className="place__line">
                              {workshop.address ?? 'Vị trí do xưởng cung cấp'}
                            </span>
                          )}
                          {workshop.hoursLabel && (
                            <span className="place__line">
                              {workshop.hoursLabel}
                            </span>
                          )}
                        </span>
                        <span className="place__tags">
                          {workshop.currentStatus && (
                            <span
                              className={cx(
                                'status',
                                `status--${workshop.currentStatus}`,
                              )}
                            >
                              {statusLabel(
                                workshop.currentStatus,
                                workshop.isDemo,
                              )}
                            </span>
                          )}
                          {workshop.isDemo && (
                            <>
                              {workshop.hasExperience && (
                                <span className="tag">Trải nghiệm làm gốm</span>
                              )}
                              <span className="tag">Minh họa</span>
                            </>
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
