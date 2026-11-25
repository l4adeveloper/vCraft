import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cx } from '#/lib/format'

/**
 * Biểu đồ của bảng điều khiển, vẽ bằng SVG. Màu lấy từ biến CSS --viz-* trong
 * `admin-dashboard.css` (đã kiểm tra tương phản và mù màu). Mỗi biểu đồ có
 * bảng số liệu ẩn cho trình đọc màn hình và chú thích khi rê chuột.
 */

function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const update = () => setWidth(Math.max(120, Math.round(node.clientWidth)))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Mốc trục tròn số: 0, 5, 10… hoặc 0, 20, 40… sao cho giá trị lớn nhất vừa khít. */
function niceScale(max: number, ticks = 3) {
  if (max <= 0) return { top: ticks, step: 1 }
  const raw = max / ticks
  const power = 10 ** Math.floor(Math.log10(raw))
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
  return { top: step * ticks, step }
}

interface TooltipState {
  x: number
  y: number
  content: ReactNode
}

function Tooltip({ state }: { state: TooltipState | null }) {
  if (!state) return null
  return (
    <div
      className="viz-tip"
      style={{ left: state.x, top: state.y }}
      role="presentation"
    >
      {state.content}
    </div>
  )
}

/* ---------- Thanh tiến độ mảnh trong ô chỉ số ---------- */

export function Meter({
  value,
  max,
  tone = 'primary',
}: {
  value: number
  max: number
  tone?: 'primary' | 'secondary'
}) {
  const share = max > 0 ? Math.min(1, value / max) : 0
  return (
    <span className="meter" aria-hidden="true">
      <span
        className={cx('meter__fill', `meter__fill--${tone}`)}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  )
}

/* ---------- Biểu đồ vành khuyên: một tổng chia thành vài phần ---------- */

export interface Slice {
  key: string
  label: string
  value: number
  color: string
}

export function Donut({
  slices,
  centerValue,
  centerLabel,
  caption,
}: {
  slices: Array<Slice>
  centerValue: string
  centerLabel: string
  caption: string
}) {
  const [hover, setHover] = useState<string | null>(null)
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const size = 176
  const radius = 72
  const thickness = 26
  const circumference = 2 * Math.PI * radius
  // Khe 2px màu nền giữa các phần.
  const gap = slices.filter((slice) => slice.value > 0).length > 1 ? 2 : 0

  let offset = 0
  const arcs = slices.map((slice) => {
    const length = total ? (slice.value / total) * circumference : 0
    const arc = {
      ...slice,
      dash: Math.max(0, length - gap),
      offset,
      share: total ? slice.value / total : 0,
    }
    offset += length
    return arc
  })
  const hovered = arcs.find((arc) => arc.key === hover)

  return (
    <figure className="donut">
      <div className="donut__plot">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--viz-track)"
            strokeWidth={thickness}
          />
          {total > 0 &&
            arcs.map((arc) =>
              arc.dash > 0 ? (
                <circle
                  key={arc.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={hover === arc.key ? thickness + 6 : thickness}
                  strokeDasharray={`${arc.dash} ${circumference - arc.dash}`}
                  strokeDashoffset={-arc.offset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  className="donut__arc"
                  onPointerEnter={() => setHover(arc.key)}
                  onPointerLeave={() => setHover(null)}
                />
              ) : null,
            )}
        </svg>
        <div className="donut__center">
          <strong>
            {hovered ? `${Math.round(hovered.share * 100)}%` : centerValue}
          </strong>
          <span>{hovered ? hovered.label : centerLabel}</span>
        </div>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <ul className="legend legend--stack">
        {arcs.map((arc) => (
          <li
            key={arc.key}
            onPointerEnter={() => setHover(arc.key)}
            onPointerLeave={() => setHover(null)}
          >
            <i style={{ background: arc.color }} aria-hidden="true" />
            <span className="legend__label">{arc.label}</span>
            <span className="legend__value">
              {arc.value}
              <small>{total ? `${Math.round(arc.share * 100)}%` : '—'}</small>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

/* ---------- Biểu đồ cột theo tháng ---------- */

export interface Point {
  key: string
  label: string
  /** Nhãn đầy đủ trong chú thích, ví dụ "tháng 11/2026". */
  title: string
  value: number
}

export function Columns({
  points,
  format,
  unit,
  caption,
  height = 196,
}: {
  points: Array<Point>
  format: (value: number) => string
  unit: string
  caption: string
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>(320)
  const [tip, setTip] = useState<TooltipState | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const left = 30
  const bottom = 24
  const top = 8
  const plotH = height - bottom - top
  const plotW = width - left
  const { top: max, step } = niceScale(Math.max(...points.map((p) => p.value)))
  const band = plotW / points.length
  const barW = Math.min(24, band * 0.56)
  // Dải hẹp thì chỉ ghi nhãn cách quãng, luôn giữ nhãn tháng mới nhất.
  const labelEvery = band < 34 ? 2 : 1
  const y = (value: number) => top + plotH - (value / max) * plotH
  const ticks = Array.from(
    { length: Math.round(max / step) + 1 },
    (_, i) => i * step,
  )

  return (
    <figure className="viz" ref={ref}>
      <svg
        width={width}
        height={height}
        aria-hidden="true"
        onPointerLeave={() => {
          setTip(null)
          setActive(null)
        }}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={left}
              x2={width}
              y1={y(tick)}
              y2={y(tick)}
              className={tick === 0 ? 'viz__base' : 'viz__grid'}
            />
            <text
              x={left - 8}
              y={y(tick)}
              className="viz__tick"
              textAnchor="end"
              dy="0.32em"
            >
              {format(tick)}
            </text>
          </g>
        ))}
        {points.map((point, index) => {
          const x = left + band * index + (band - barW) / 2
          const h = Math.max(0, y(0) - y(point.value))
          const r = Math.min(4, h)
          const last = index === points.length - 1
          return (
            <g key={point.key}>
              {h > 0 && (
                <path
                  className={cx(
                    'viz__bar',
                    active !== null && active !== index && 'is-dim',
                    last && 'is-current',
                  )}
                  d={`M${x},${y(0)} V${y(point.value) + r} Q${x},${y(point.value)} ${x + r},${y(point.value)} H${x + barW - r} Q${x + barW},${y(point.value)} ${x + barW},${y(point.value) + r} V${y(0)} Z`}
                />
              )}
              {(labelEvery === 1 ||
                (points.length - 1 - index) % labelEvery === 0) && (
                <text
                  x={x + barW / 2}
                  y={height - 6}
                  className={cx('viz__tick', last && 'is-strong')}
                  textAnchor="middle"
                >
                  {point.label}
                </text>
              )}
              {/* Vùng rê chuột rộng bằng cả dải, lớn hơn cột. */}
              <rect
                x={left + band * index}
                y={top}
                width={band}
                height={plotH}
                fill="transparent"
                onPointerEnter={() => {
                  setActive(index)
                  setTip({
                    x: x + barW / 2,
                    y: y(point.value) - 8,
                    content: (
                      <>
                        <span>{point.title}</span>
                        <strong>
                          {format(point.value)} {unit}
                        </strong>
                      </>
                    ),
                  })
                }}
              />
            </g>
          )
        })}
      </svg>
      <Tooltip state={tip} />
      <DataTable
        caption={caption}
        points={points}
        format={format}
        unit={unit}
      />
    </figure>
  )
}

/* ---------- Biểu đồ vùng: xu hướng một đại lượng ---------- */

export function Area({
  points,
  format,
  caption,
  height = 168,
}: {
  points: Array<Point>
  format: (value: number) => string
  caption: string
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>(320)
  const [index, setIndex] = useState<number | null>(null)
  const top = 12
  const bottom = 22
  const plotH = height - top - bottom
  const { top: max } = niceScale(Math.max(...points.map((p) => p.value)), 2)
  const stepX = points.length > 1 ? width / (points.length - 1) : width
  const xy = points.map(
    (point, i) =>
      [i * stepX, top + plotH - (point.value / max) * plotH] as const,
  )
  // Đường cong mềm (Catmull–Rom chuyển sang Bézier), không vượt khỏi khung.
  const line = xy
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`
      const [x0, y0] = xy[i - 2] ?? xy[i - 1]
      const [x1, y1] = xy[i - 1]
      const [x3, y3] = xy[i + 1] ?? [x, y]
      const c1x = x1 + (x - x0) / 6
      const c1y = Math.min(top + plotH, y1 + (y - y0) / 6)
      const c2x = x - (x3 - x1) / 6
      const c2y = Math.min(top + plotH, y - (y3 - y1) / 6)
      return `C${c1x},${c1y} ${c2x},${c2y} ${x},${y}`
    })
    .join(' ')
  const area = `${line} L${width},${top + plotH} L0,${top + plotH} Z`
  const active = index === null ? null : points[index]

  return (
    <figure className="viz" ref={ref}>
      <svg
        width={width}
        height={height}
        aria-hidden="true"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const i = Math.round((event.clientX - box.left) / stepX)
          setIndex(Math.max(0, Math.min(points.length - 1, i)))
        }}
        onPointerLeave={() => setIndex(null)}
      >
        <defs>
          <linearGradient id="viz-area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--viz-1)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--viz-1)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line
          x1={0}
          x2={width}
          y1={top + plotH}
          y2={top + plotH}
          className="viz__base"
        />
        <path d={area} fill="url(#viz-area-fill)" />
        <path d={line} className="viz__line" />
        {points.map((point, i) =>
          i === 0 ||
          i === points.length - 1 ||
          i === Math.floor(points.length / 2) ? (
            <text
              key={point.key}
              x={xy[i][0]}
              y={height - 4}
              className="viz__tick"
              textAnchor={
                i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'
              }
            >
              {point.label}
            </text>
          ) : null,
        )}
        {index !== null && (
          <g>
            <line
              x1={xy[index][0]}
              x2={xy[index][0]}
              y1={top}
              y2={top + plotH}
              className="viz__cross"
            />
            <circle
              cx={xy[index][0]}
              cy={xy[index][1]}
              r={5}
              className="viz__dot"
            />
          </g>
        )}
      </svg>
      {active && index !== null && (
        <Tooltip
          state={{
            x: Math.min(Math.max(xy[index][0], 70), width - 70),
            y: xy[index][1] - 12,
            content: (
              <>
                <span>{active.title}</span>
                <strong>{format(active.value)}</strong>
              </>
            ),
          }}
        />
      )}
      <DataTable caption={caption} points={points} format={format} unit="" />
    </figure>
  )
}

/* ---------- Thanh ngang xếp hạng ---------- */

export function BarList({
  rows,
  format,
  caption,
}: {
  rows: Array<{ key: string; label: string; value: number; note?: string }>
  format: (value: number) => string
  caption: string
}) {
  const max = Math.max(1, ...rows.map((row) => row.value))
  if (!rows.length)
    return <p className="dash-empty">Chưa có dữ liệu trong kỳ này.</p>
  return (
    <figure className="barlist">
      <figcaption className="sr-only">{caption}</figcaption>
      <ul>
        {rows.map((row) => (
          <li
            key={row.key}
            title={row.note ? `${row.label}: ${row.note}` : undefined}
          >
            <div className="barlist__text">
              <span>{row.label}</span>
              <strong>{format(row.value)}</strong>
            </div>
            <span className="barlist__track" aria-hidden="true">
              <span
                className="barlist__fill"
                style={{ width: `${(row.value / max) * 100}%` }}
              />
            </span>
            {row.note && <small>{row.note}</small>}
          </li>
        ))}
      </ul>
    </figure>
  )
}

/* ---------- Thanh chia phần: một tổng, vài thành phần ---------- */

export function SegmentBar({
  parts,
  caption,
}: {
  parts: Array<{ key: string; label: string; value: number; color: string }>
  caption: string
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  return (
    <figure className="segbar">
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="segbar__bar" aria-hidden="true">
        {total === 0 ? (
          <span className="segbar__empty" />
        ) : (
          parts
            .filter((part) => part.value > 0)
            .map((part) => (
              <span
                key={part.key}
                style={{ flexGrow: part.value, background: part.color }}
                title={`${part.label}: ${part.value}`}
              />
            ))
        )}
      </div>
      <ul className="legend">
        {parts.map((part) => (
          <li key={part.key}>
            <i style={{ background: part.color }} aria-hidden="true" />
            <span className="legend__label">{part.label}</span>
            <span className="legend__value">
              {part.value}
              <small>
                {total ? `${Math.round((part.value / total) * 100)}%` : '—'}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

/* ---------- Vòng tỉ lệ nhỏ trong bảng ---------- */

export function Ring({ share }: { share: number }) {
  const r = 8
  const c = 2 * Math.PI * r
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 22 22"
      aria-hidden="true"
      className="ring"
    >
      <circle cx={11} cy={11} r={r} className="ring__track" />
      <circle
        cx={11}
        cy={11}
        r={r}
        className="ring__fill"
        strokeDasharray={`${Math.min(1, share) * c} ${c}`}
        transform="rotate(-90 11 11)"
      />
    </svg>
  )
}

function DataTable({
  caption,
  points,
  format,
  unit,
}: {
  caption: string
  points: Array<Point>
  format: (value: number) => string
  unit: string
}) {
  return (
    // Bảng nằm trong khối ẩn: thẻ table tự giãn theo nội dung nên không tự thu về 1px.
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <tbody>
          {points.map((point) => (
            <tr key={point.key}>
              <th scope="row">{point.title}</th>
              <td>
                {format(point.value)} {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
