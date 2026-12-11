import { Link } from '@tanstack/react-router'
import { STAT_RANGES, formatMoneyShort, formatPercent } from '#/lib/admin-stats'
import { cx, daysBetween, formatDate, formatNumber } from '#/lib/format'
import { Ring } from './charts'
import type { AdminStats, StatRange } from '#/lib/admin-stats'

/** Các khối của trang Tổng quan quản trị: chọn kỳ, nghệ nhân nổi bật, việc cần làm, đơn sắp đến hạn. */
export function RangePicker({ current }: { current: StatRange }) {
  return (
    <nav className="range-picker" aria-label="Khoảng thời gian thống kê">
      {(Object.keys(STAT_RANGES) as Array<StatRange>).map((range) => (
        <Link
          key={range}
          to="/admin"
          search={{ range: range === '30d' ? undefined : range }}
          aria-current={range === current ? 'true' : undefined}
          className={cx(range === current && 'is-active')}
          preload={false}
        >
          {STAT_RANGES[range].label}
        </Link>
      ))}
    </nav>
  )
}

export function TopArtisans({ stats }: { stats: AdminStats }) {
  if (!stats.topArtisans.length) {
    return (
      <p className="dash-empty">
        Chưa có lời mời chào giá nào trong {STAT_RANGES[stats.range].label} qua
      </p>
    )
  }
  return (
    <div className="table-scroll">
      <table className="dash-table">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Nghệ nhân</th>
            <th scope="col" className="num">
              Được mời
            </th>
            <th scope="col" className="num">
              Chào giá
            </th>
            <th scope="col" className="num">
              Trúng đơn
            </th>
            <th scope="col" className="num">
              Doanh thu
            </th>
            <th scope="col" className="num">
              Phản hồi
            </th>
          </tr>
        </thead>
        <tbody>
          {stats.topArtisans.map((artisan, index) => {
            const answered = artisan.offered + artisan.declined
            return (
              <tr key={artisan.email}>
                <td className="rank">{index + 1}</td>
                <td>
                  <span className="person">
                    <span
                      className="dash-avatar dash-avatar--small"
                      aria-hidden="true"
                    >
                      {artisan.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <strong>{artisan.name}</strong>
                      <small>{artisan.workshop ?? artisan.email}</small>
                    </span>
                  </span>
                </td>
                <td className="num">{formatNumber(artisan.invited)}</td>
                <td className="num">{formatNumber(artisan.offered)}</td>
                <td className="num">{formatNumber(artisan.won)}</td>
                <td className="num">
                  {artisan.value ? `${formatMoneyShort(artisan.value)} ₫` : '—'}
                </td>
                <td className="num">
                  <span className="ratio">
                    <Ring
                      share={artisan.invited ? answered / artisan.invited : 0}
                    />
                    {formatPercent(answered, artisan.invited)}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function countOpen(stats: AdminStats) {
  return Object.values(stats.tasks).filter((count) => count > 0).length
}

export function Tasks({ stats }: { stats: AdminStats }) {
  const { tasks } = stats
  const items = [
    {
      key: 'artisans',
      count: tasks.pendingArtisans,
      text: 'hồ sơ hộ làm nghề chờ duyệt',
      done: 'Đã duyệt hết hồ sơ hộ làm nghề',
      to: { tab: 'artisans' as const },
    },
    {
      key: 'stale',
      count: tasks.staleRequests,
      text: 'yêu cầu quá 3 ngày chưa có chào giá',
      done: 'Không có yêu cầu bị bỏ lỡ',
      to: { tab: 'quotes' as const },
    },
    {
      key: 'due',
      count: tasks.dueSoon,
      text: 'đơn sắp hoặc đã quá hạn giao',
      done: 'Không có đơn sắp đến hạn',
      to: { tab: 'quotes' as const },
    },
    {
      key: 'allocate',
      count: tasks.unallocated,
      text: 'yêu cầu đang chờ điều phối xưởng',
      done: 'Không có yêu cầu chờ điều phối xưởng',
      to: { tab: 'quotes' as const },
    },
    {
      key: 'notices',
      count: tasks.draftNotices,
      text: 'tin cộng đồng còn ở bản nháp',
      done: 'Không còn tin nháp',
      to: { tab: 'notices' as const },
    },
  ]
  return (
    <ul className="tasks">
      {items.map((item) => (
        <li key={item.key} className={cx(item.count === 0 && 'is-done')}>
          <span className="tasks__box" aria-hidden="true">
            {item.count === 0 && (
              <svg viewBox="0 0 16 16" width="12" height="12">
                <path
                  d="m3.5 8.5 3 3 6-7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </span>
          {item.count === 0 ? (
            <span>{item.done}</span>
          ) : (
            <Link to="/admin" search={item.to} preload={false}>
              <strong>{formatNumber(item.count)}</strong> {item.text}
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}

export function Upcoming({ stats }: { stats: AdminStats }) {
  if (!stats.upcoming.length) {
    return <p className="dash-empty">Không có đơn nào sắp đến hạn giao</p>
  }
  return (
    <div className="table-scroll">
      <table className="dash-table">
        <thead>
          <tr>
            <th scope="col">Mã</th>
            <th scope="col">Khách hàng</th>
            <th scope="col">Sản phẩm</th>
            <th scope="col" className="num">
              Số lượng
            </th>
            <th scope="col">Hạn giao</th>
            <th scope="col">Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          {stats.upcoming.map((row) => {
            const left = daysBetween(stats.today, row.deadline) - 1
            return (
              <tr key={row.id}>
                <td>
                  <Link
                    className="code-link"
                    to="/admin"
                    search={{ tab: 'quotes', q: row.code }}
                    preload={false}
                  >
                    {row.code.slice(0, 9)}…
                  </Link>
                </td>
                <td>
                  <span className="cell-stack">
                    <strong>{row.name}</strong>
                    {row.organization && <small>{row.organization}</small>}
                  </span>
                </td>
                <td>{row.productType}</td>
                <td className="num">{formatNumber(row.quantity)}</td>
                <td>
                  <span className="cell-stack">
                    {formatDate(row.deadline)}
                    <small
                      className={cx(
                        'due',
                        left < 0 && 'due--late',
                        left >= 0 && left <= 3 && 'due--soon',
                      )}
                    >
                      {left < 0
                        ? `Quá hạn ${-left} ngày`
                        : left === 0
                          ? 'Hạn hôm nay'
                          : `Còn ${left} ngày`}
                    </small>
                  </span>
                </td>
                <td>
                  <span className="pill">{row.stateLabel}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </svg>
  )
}

/* ---------- Xuất báo cáo CSV (mở được bằng Excel) ---------- */
