import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { useInView } from 'motion/react'
import { Link } from '@tanstack/react-router'
import type * as LeafletModule from 'leaflet'
import type { Map as LeafletMap, Marker, Popup } from 'leaflet'
import { ArrowUpRight } from '#/components/ui/Icon'
import { Reveal } from '#/components/ui/Reveal'
import { SectionTitle } from '#/components/ui/SectionTitle'
import { WheelMark } from '#/components/ui/WheelMark'
import { cx, formatNumber, pad2 } from '#/lib/format'
import { openStreetMapTiles, VILLAGE_CENTER } from '#/lib/village-map'
import {
  formatWorkshopHours,
  isWorkshopOpen,
  vietnamVisitTime,
} from '#/lib/workshop-hours'
import { useExplore } from '#/state/explore'
import type { PublicWorkshopLocation } from '#/lib/artisan'

type Leaflet = typeof LeafletModule
type LoadState = 'idle' | 'loading' | 'ready' | 'error'
type VisitStatus = 'open' | 'appointment' | 'closed'

type MapWorkshop = PublicWorkshopLocation & {
  number: number
  currentStatus: VisitStatus | null
  hoursLabel: string | null
}

const VISIBLE_WORKSHOP_ROWS = 4

const STATUS_LABELS: Record<VisitStatus, string> = {
  open: 'Đang đón khách',
  appointment: 'Đón khách theo hẹn',
  closed: 'Ngoài giờ đón khách',
}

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
  workshop: PublicWorkshopLocation,
  openIds: ReadonlySet<string>,
): VisitStatus | null {
  if (!workshop.openingHours) return null
  if (workshop.openingHours.appointmentOnly) return 'appointment'
  return openIds.has(workshop.id) ? 'open' : 'closed'
}

function matchesFilters(
  workshop: MapWorkshop,
  onlyOpen: boolean,
  onlyExperience: boolean,
) {
  return (
    (!onlyOpen || workshop.currentStatus === 'open') &&
    (!onlyExperience || workshop.experience.trim() !== '')
  )
}

/** Nội dung popup trên ghim của xưởng đang chọn. */
function PlacePopup({ workshop }: { workshop: MapWorkshop }) {
  const [lat, lng] = workshop.position
  return (
    <article className="place-pop" aria-label={`Thông tin ${workshop.name}`}>
      {workshop.currentStatus && (
        <p className={cx('status', `status--${workshop.currentStatus}`)}>
          {STATUS_LABELS[workshop.currentStatus]}
        </p>
      )}
      <h3>{workshop.name}</h3>
      {workshop.address && <p>{workshop.address}</p>}
      {workshop.hoursLabel && (
        <p className="place-pop__hours">{workshop.hoursLabel}</p>
      )}
      {workshop.experience && (
        <p className="place-pop__experience">
          <strong>Trải nghiệm:</strong> {workshop.experience}
        </p>
      )}
      {workshop.productTypes.length > 0 && (
        <p className="place-pop__types">
          Nhận làm {workshop.productTypes.join(', ').toLowerCase()}
        </p>
      )}
      <div className="place-pop__actions">
        <Link
          className="btn btn--primary btn--small"
          to="/products"
          search={{ workshop: workshop.id }}
        >
          {workshop.productCount
            ? `Xem ${formatNumber(workshop.productCount)} sản phẩm`
            : 'Xem xưởng'}
        </Link>
        <a
          className="link-arrow"
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`}
          target="_blank"
          rel="noreferrer"
        >
          Chỉ đường <ArrowUpRight size={16} />
        </a>
      </div>
    </article>
  )
}

export function VillageMap({
  workshops,
}: {
  workshops: Array<PublicWorkshopLocation>
}) {
  const { selectedWorkshopId, selectWorkshop } = useExplore()
  const searchId = useId()
  const [search, setSearch] = useState('')
  const [onlyOpen, setOnlyOpen] = useState(false)
  const [onlyExperience, setOnlyExperience] = useState(false)
  const [state, setState] = useState<LoadState>('idle')
  const [attempt, setAttempt] = useState(0)
  const [tilesFailed, setTilesFailed] = useState(false)
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set())
  // Nơi React vẽ nội dung popup; Leaflet giữ phần khung và mũi chỉ xuống ghim.
  const [popupNode, setPopupNode] = useState<HTMLElement | null>(null)

  const section = useRef<HTMLElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const leaflet = useRef<Leaflet | null>(null)
  const map = useRef<LeafletMap | null>(null)
  const popup = useRef<Popup | null>(null)
  const markers = useRef(new Map<string, Marker>())
  const fitted = useRef(false)
  const near = useInView(section, { once: true, margin: '600px 0px' })

  const mapWorkshops = useMemo(
    () =>
      workshops.map((workshop, index): MapWorkshop => ({
        ...workshop,
        number: index + 1,
        currentStatus: workshopStatus(workshop, openIds),
        hoursLabel: formatWorkshopHours(workshop.openingHours),
      })),
    [workshops, openIds],
  )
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

  // Trạng thái "đang đón khách" tính theo giờ Việt Nam, cập nhật mỗi phút.
  useEffect(() => {
    const scheduled = workshops.filter(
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
  }, [workshops])

  // Xưởng được chọn từ nơi khác (thẻ nghệ nhân) mà đang bị bộ lọc che thì bỏ
  // lọc để nó hiện ra; mã không có trên bản đồ thì bỏ chọn.
  useEffect(() => {
    if (!selectedWorkshopId || selectedId) return
    const workshop = mapWorkshops.find(({ id }) => id === selectedWorkshopId)
    if (!workshop) {
      selectWorkshop(null)
      return
    }
    setOnlyOpen(false)
    setOnlyExperience(false)
    if (!normalizeWorkshopName(workshop.name).includes(searchName))
      setSearch('')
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

        const node = document.createElement('div')
        popup.current = L.popup({
          className: 'village-popup',
          // Ghim cao 48px, mũi popup đặt ngay trên đầu ghim.
          offset: [0, -42],
          maxWidth: 300,
          minWidth: 220,
          autoPanPadding: [24, 24],
          closeButton: true,
        }).setContent(node)
        instance.on('popupclose', () => selectWorkshop(null))
        // Leaflet ghi sẵn nhãn tiếng Anh cho nút đóng.
        instance.on('popupopen', ({ popup: opened }) => {
          opened
            .getElement()
            ?.querySelector('.leaflet-popup-close-button')
            ?.setAttribute('aria-label', 'Đóng thông tin xưởng')
        })

        leaflet.current = L
        map.current = instance
        setPopupNode(node)
        setState('ready')
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [near, attempt, selectWorkshop])

  useEffect(
    () => () => {
      map.current?.remove()
      map.current = null
    },
    [],
  )

  // Đưa mọi xưởng vào khung nhìn một lần khi bản đồ sẵn sàng.
  useEffect(() => {
    const instance = map.current
    if (state !== 'ready' || !instance || fitted.current || !workshops.length)
      return
    fitted.current = true
    // Đã chọn sẵn một xưởng (từ thẻ nghệ nhân) thì để hiệu ứng chọn đưa nó vào giữa.
    if (selectedWorkshopId) return
    instance.fitBounds(
      workshops.map((workshop) => workshop.position),
      { maxZoom: 16, padding: [48, 48] },
    )
  }, [state, workshops, selectedWorkshopId])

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

  // Đồng bộ lựa chọn: nhấn mạnh pin và mở popup ngay trên ghim.
  useEffect(() => {
    const instance = map.current
    const card = popup.current
    if (state !== 'ready' || !instance || !card) return
    markers.current.forEach((marker, id) => {
      marker.getElement()?.classList.toggle('is-selected', id === selectedId)
      marker.setZIndexOffset(id === selectedId ? 1000 : 0)
    })
    if (!selected) {
      if (instance.hasLayer(card)) instance.closePopup(card)
      return
    }
    // Đưa ghim vào khung nhìn trước, rồi để popup tự lùi bản đồ cho vừa nội dung.
    if (!instance.getBounds().pad(-0.15).contains(selected.position)) {
      instance.setView(selected.position, Math.max(instance.getZoom(), 16), {
        animate: false,
      })
    }
    card.setLatLng(selected.position)
    if (instance.hasLayer(card)) card.update()
    else card.openOn(instance)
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
              Vị trí và giờ đón khách do các xưởng đã được duyệt cung cấp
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
            {popupNode && selected
              ? createPortal(<PlacePopup workshop={selected} />, popupNode)
              : null}
          </div>

          <div className="village__list">
            <div className="field village__search">
              <label htmlFor={searchId}>Tìm theo tên xưởng</label>
              <input
                id={searchId}
                type="search"
                value={search}
                disabled={!workshops.length}
                onChange={(event) => searchWorkshops(event.currentTarget.value)}
              />
            </div>
            <p className="village__count" role="status">
              {visible.length} / {mapWorkshops.length} xưởng
            </p>
            {!workshops.length ? (
              <div className="empty">
                <p>
                  Chưa có xưởng nào công bố vị trí. Nghệ nhân chọn vị trí xưởng
                  trong Hồ sơ xưởng để xuất hiện trên bản đồ
                </p>
              </div>
            ) : visible.length === 0 ? (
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
                          <span className="place__line">
                            {workshop.address ?? 'Vị trí do xưởng cung cấp'}
                          </span>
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
                              {STATUS_LABELS[workshop.currentStatus]}
                            </span>
                          )}
                          {workshop.experience && (
                            <span className="tag">Trải nghiệm làm gốm</span>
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
