import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { STAT_RANGES, formatMoneyShort, formatPercent } from '#/lib/admin-stats'
import { cx, formatDateTime, formatNumber } from '#/lib/format'
import type { StatRange, WorkshopPerformance } from '#/lib/admin-stats'

type SortKey =
  | 'name'
  | 'invited'
  | 'responseRate'
  | 'responseHours'
  | 'winRate'
  | 'value'
  | 'views'

const COLUMNS: Array<{ key: SortKey; label: string; numeric?: boolean }> = [
  { key: 'name', label: 'Xưởng' },
  { key: 'invited', label: 'Lời mời', numeric: true },
  { key: 'responseRate', label: 'Tỉ lệ phản hồi', numeric: true },
  { key: 'responseHours', label: 'Phản hồi sau', numeric: true },
  { key: 'winRate', label: 'Tỉ lệ được chọn', numeric: true },
  { key: 'value', label: 'Doanh thu đã giao', numeric: true },
  { key: 'views', label: 'Lượt xem', numeric: true },
]

function ratio(part: number, whole: number) {
  return whole ? part / whole : -1
}

function sortValue(row: WorkshopPerformance, key: SortKey) {
  switch (key) {
    case 'name':
      return row.workshop ?? row.name
    case 'responseRate':
      return ratio(row.responded, row.invited)
    case 'winRate':
      return ratio(row.won, row.offered)
    case 'responseHours':
      // Chưa có dữ liệu xếp cuối khi sắp tăng dần.
      return row.responseHours ?? Number.MAX_SAFE_INTEGER
    default:
      return row[key]
  }
}

function hours(value: number | null) {
  if (value === null) return '—'
  if (value < 1) return 'dưới 1 giờ'
  if (value < 48) return `${Math.round(value)} giờ`
  return `${Math.round(value / 24)} ngày`
}

export function PerformancePanel({
  rows,
  range,
}: {
  rows: Array<WorkshopPerformance>
  range: StatRange
}) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: 'value',
    desc: true,
  })
  const sorted = [...rows].sort((a, b) => {
    const x = sortValue(a, sort.key)
    const y = sortValue(b, sort.key)
    const order =
      typeof x === 'string' && typeof y === 'string'
        ? x.localeCompare(y, 'vi')
        : Number(x) - Number(y)
    return sort.desc ? -order : order
  })
  const warnings = rows.filter((row) => row.overdue > 0)
  const totals = rows.reduce(
    (sum, row) => ({
      invited: sum.invited + row.invited,
      responded: sum.responded + row.responded,
      value: sum.value + row.value,
    }),
    { invited: 0, responded: 0, value: 0 },
  )

  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>Hiệu suất xưởng</h1>
          <p>
            {formatNumber(rows.length)} xưởng đã duyệt · tỉ lệ phản hồi chung{' '}
            {formatPercent(totals.responded, totals.invited)} · doanh thu đơn đã
            giao {formatMoneyShort(totals.value)} ₫ trong{' '}
            {STAT_RANGES[range].label} qua
          </p>
        </div>
        <div className="dash-head__actions">
          <nav className="range-picker" aria-label="Khoảng thời gian">
            {(Object.keys(STAT_RANGES) as Array<StatRange>).map((key) => (
              <Link
                key={key}
                to="/admin"
                search={{
                  tab: 'performance',
                  range: key === '30d' ? undefined : key,
                }}
                aria-current={key === range ? 'true' : undefined}
                className={cx(key === range && 'is-active')}
                preload={false}
              >
                {STAT_RANGES[key].label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      {warnings.length > 0 && (
        <section className="dash-card perf-warning" role="status">
          <h2>Xưởng chưa phản hồi khách</h2>
          <ul>
            {warnings.map((row) => (
              <li key={row.email}>
                <strong>{row.workshop ?? row.name}</strong> có{' '}
                {formatNumber(row.overdue)} yêu cầu chờ quá 3 ngày ·{' '}
                <a href={`mailto:${row.email}`}>{row.email}</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="dash-card" aria-label="Bảng hiệu suất">
        {rows.length ? (
          <div className="table-scroll">
            <table className="dash-table perf-table">
              <thead>
                <tr>
                  {COLUMNS.map((column) => {
                    const active = sort.key === column.key
                    return (
                      <th
                        key={column.key}
                        scope="col"
                        className={cx(column.numeric && 'num')}
                        aria-sort={
                          active
                            ? sort.desc
                              ? 'descending'
                              : 'ascending'
                            : 'none'
                        }
                      >
                        <button
                          type="button"
                          className="perf-sort"
                          onClick={() =>
                            setSort({
                              key: column.key,
                              desc: active
                                ? !sort.desc
                                : column.key !== 'name' &&
                                  column.key !== 'responseHours',
                            })
                          }
                        >
                          {column.label}
                          <span aria-hidden="true">
                            {active ? (sort.desc ? ' ▼' : ' ▲') : ''}
                          </span>
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {sorted.map((row) => (
                  <tr key={row.email}>
                    <td>
                      <span className="cell-stack">
                        <strong>{row.workshop ?? 'Chưa có hồ sơ xưởng'}</strong>
                        <small>
                          {row.name} · {formatNumber(row.products)} sản phẩm ·{' '}
                          {row.lastSignInAt
                            ? `vào lần cuối ${formatDateTime(row.lastSignInAt)}`
                            : 'chưa ghi nhận đăng nhập'}
                        </small>
                      </span>
                    </td>
                    <td className="num">
                      {formatNumber(row.invited)}
                      {row.overdue > 0 && (
                        <small className="due due--late">
                          {' '}
                          · {formatNumber(row.overdue)} quá hạn
                        </small>
                      )}
                    </td>
                    <td className="num">
                      {formatPercent(row.responded, row.invited)}
                    </td>
                    <td className="num">{hours(row.responseHours)}</td>
                    <td className="num">
                      {formatPercent(row.won, row.offered)}
                      <small className="perf-sub">
                        {formatNumber(row.won)}/{formatNumber(row.offered)}
                      </small>
                    </td>
                    <td className="num">
                      {row.value ? `${formatMoneyShort(row.value)} ₫` : '—'}
                      {row.won > 0 && (
                        <small className="perf-sub">
                          {formatNumber(row.delivered)} đã giao
                        </small>
                      )}
                    </td>
                    <td className="num">{formatNumber(row.views)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="dash-empty">Chưa có xưởng nào được duyệt</p>
        )}
        <p className="perf-note">
          Thời gian phản hồi tính từ lúc khách gửi yêu cầu đến lần đầu xưởng
          chào giá hoặc từ chối; yêu cầu gửi trước khi có số liệu này không được
          tính.
        </p>
      </section>
    </div>
  )
}
