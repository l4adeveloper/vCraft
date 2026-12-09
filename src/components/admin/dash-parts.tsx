import { cx, formatNumber } from '#/lib/format'
import { Meter } from './charts'
import type { ReactNode } from 'react'

/** Thành phần dùng chung của các dashboard (quản trị và xưởng): thẻ, chỉ số, số liệu nhỏ. */
export function Card({
  title,
  subtitle,
  className,
  children,
}: {
  title: string
  subtitle?: string
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cx('dash-card', className)}>
      <header className="dash-card__head">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </header>
      {children}
    </section>
  )
}

export const KPI_ICONS = {
  value:
    'M12 3v18M16.5 7.5c-.8-1.2-2.4-2-4.5-2-2.6 0-4.5 1.3-4.5 3.2 0 4.5 9 2.3 9 6.8 0 1.9-1.9 3.3-4.5 3.3-2.2 0-3.9-.9-4.7-2.3',
  quotes: 'M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 16h6',
  rate: 'M4 18 10 12l4 4 6-8M15 8h5v5',
  artisans:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
  views:
    'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
} as const

export function Kpi({
  icon,
  label,
  value,
  unit,
  note,
  delta,
  deltaIsPoints,
  since,
  meter,
  meterLabel,
  tone = 'primary',
}: {
  icon: keyof typeof KPI_ICONS
  label: string
  value: string
  unit?: string
  note: string
  delta?: number | null
  deltaIsPoints?: boolean
  since?: string
  meter: { value: number; max: number }
  meterLabel: string
  tone?: 'primary' | 'secondary'
}) {
  return (
    <article className="kpi">
      <div className="kpi__top">
        <div>
          <p className="kpi__value">
            {value}
            {unit && <small>{unit}</small>}
          </p>
          <h2 className="kpi__label">{label}</h2>
        </div>
        <span
          className={cx('kpi__icon', `kpi__icon--${tone}`)}
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={KPI_ICONS[icon]} />
          </svg>
        </span>
      </div>
      <p className="kpi__note">
        {note}
        {delta !== undefined && (
          <Delta value={delta} points={deltaIsPoints} since={since} />
        )}
      </p>
      <div className="kpi__meter">
        <Meter value={meter.value} max={meter.max} tone={tone} />
        <span>{meterLabel}</span>
      </div>
    </article>
  )
}

export function Delta({
  value,
  points,
  since,
}: {
  value: number | null
  points?: boolean
  since?: string
}) {
  if (value === null) {
    return <span className="delta delta--flat">Chưa có số kỳ trước</span>
  }
  const shown = points
    ? `${Math.abs(Math.round(value * 1000) / 10)} điểm`
    : `${Math.abs(Math.round(value * 1000) / 10)}%`
  const dir = value > 0.0005 ? 'up' : value < -0.0005 ? 'down' : 'flat'
  return (
    <span
      className={`delta delta--${dir}`}
      title={since ? `So với ${since}` : undefined}
    >
      <span aria-hidden="true">
        {dir === 'up' ? '▲' : dir === 'down' ? '▼' : '■'}
      </span>
      <span className="sr-only">
        {dir === 'up' ? 'Tăng' : dir === 'down' ? 'Giảm' : 'Không đổi'}
      </span>
      {dir === 'flat' ? 'Không đổi' : shown}
      {since && <span className="sr-only"> so với {since}</span>}
    </span>
  )
}

export function MiniStat({
  label,
  value,
  trend,
}: {
  label: string
  value: string
  trend?: number | null
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value}
        {trend !== undefined && trend !== null && (
          <span
            className={cx('delta', trend >= 0 ? 'delta--up' : 'delta--down')}
          >
            <span aria-hidden="true">{trend >= 0 ? '▲' : '▼'}</span>
            <span className="sr-only">
              {trend >= 0 ? 'Tăng' : 'Giảm'} so với tháng trước
            </span>
            {Math.abs(Math.round(trend * 100))}%
          </span>
        )}
      </dd>
    </div>
  )
}

export function Fact({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{formatNumber(value)}</dd>
    </div>
  )
}

/** Một trang con trong dashboard: tiêu đề, mô tả, nút thao tác và nội dung. */
export function DashPanel({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <div className="dash-head__actions">{actions}</div>}
      </header>
      {children}
    </div>
  )
}
