import { Link } from '@tanstack/react-router'
import {
  QUOTE_STAGES,
  STAT_RANGES,
  change,
  formatMoneyShort,
  moneyParts,
  formatPercent,
  monthLong,
  monthShort,
} from '#/lib/admin-stats'
import {
  cx,
  daysBetween,
  formatDate,
  formatNumber,
  formatPrice,
} from '#/lib/format'
import { RevenueHistoryNotice } from '#/components/orders/RevenueHistoryNotice'
import { useCatalog } from '#/lib/use-catalog'
import {
  Area,
  BarList,
  Columns,
  Donut,
  Meter,
  Ring,
  SegmentBar,
} from './charts'
import type { AdminStats, QuoteStage, StatRange } from '#/lib/admin-stats'
import type { ReactNode } from 'react'

const STAGE_COLORS: Record<QuoteStage, string> = {
  waiting: 'var(--viz-stage-1)',
  active: 'var(--viz-stage-2)',
  done: 'var(--viz-stage-3)',
}

interface OverviewProps {
  stats: AdminStats
  name: string
}

export function Overview({ stats, name }: OverviewProps) {
  const catalog = useCatalog()
  // Mức ngân sách đã bỏ khỏi danh mục nhưng còn trong yêu cầu cũ vẫn được tính.
  const budgets = [
    ...catalog.budgets,
    ...stats.budgets
      .map((row) => row.budget)
      .filter((budget) => !catalog.budgets.includes(budget)),
  ]
  const range = STAT_RANGES[stats.range]
  const { quotes, deals, revenue } = stats
  const rate = quotes.current ? deals.current / quotes.current : 0
  const previousRate = quotes.previous ? deals.previous / quotes.previous : null
  const artisansTotal =
    stats.artisans.approved + stats.artisans.pending + stats.artisans.rejected
  const yearValue = stats.monthly.reduce((sum, month) => sum + month.value, 0)
  const yearDelivered = revenue.monthly.reduce(
    (sum, month) => sum + month.orders,
    0,
  )
  const thisMonth = stats.monthly.at(-1)
  const lastMonth = stats.monthly.at(-2)
  const average =
    stats.monthly.reduce((sum, month) => sum + month.quotes, 0) /
    Math.max(1, stats.monthly.length)

  return (
    <div className="overview">
      <header className="dash-head">
        <div>
          <h1>Chào {name}</h1>
          <p>
            Tình hình làng nghề trong {range.label} qua · số liệu đến ngày{' '}
            {formatDate(stats.today)}
          </p>
        </div>
        <div className="dash-head__actions">
          <RangePicker current={stats.range} />
          <button
            type="button"
            className="dash-btn dash-btn--ghost"
            onClick={() => downloadReport(stats)}
          >
            <DownloadIcon />
            Tải báo cáo
          </button>
          <Link
            className="dash-btn dash-btn--primary"
            to="/admin"
            search={{ tab: 'notices', compose: true }}
          >
            + Soạn tin
          </Link>
        </div>
      </header>

      <RevenueHistoryNotice revenue={revenue} />
      <section className="kpis" aria-label={`Chỉ số chính, ${range.label} qua`}>
        <Kpi
          icon="value"
          label="Doanh thu đơn đã giao"
          value={moneyParts(revenue.value)[0]}
          unit={moneyParts(revenue.value)[1]}
          note={`${formatNumber(revenue.wholesaleOrders)} đơn sỉ · ${formatNumber(revenue.retailOrders)} đơn lẻ`}
          delta={change(revenue.value, revenue.previousValue)}
          since={range.previous}
          meter={{ value: revenue.value, max: revenue.allTimeValue }}
          meterLabel={`Tổng ${formatPrice(revenue.allTimeValue)}`}
        />
        <Kpi
          icon="quotes"
          label="Yêu cầu báo giá"
          value={formatNumber(quotes.current)}
          note={`${formatNumber(quotes.quantity)} sản phẩm được hỏi`}
          delta={change(quotes.current, quotes.previous)}
          since={range.previous}
          meter={{ value: quotes.answered, max: quotes.current }}
          meterLabel={`${formatPercent(quotes.answered, quotes.current)} đã có chào giá`}
        />
        <Kpi
          icon="rate"
          label="Tỉ lệ chốt đơn"
          value={formatPercent(deals.current, quotes.current)}
          note={`${formatNumber(deals.current)}/${formatNumber(quotes.current)} yêu cầu`}
          delta={previousRate === null ? null : rate - previousRate}
          deltaIsPoints
          since={range.previous}
          meter={{ value: deals.current, max: quotes.current }}
          meterLabel="Tính trên yêu cầu trong kỳ"
        />
        <Kpi
          icon="artisans"
          label="Hộ làm nghề đã duyệt"
          value={formatNumber(stats.artisans.approved)}
          note={
            stats.artisans.pending
              ? `${formatNumber(stats.artisans.pending)} hộ đang chờ duyệt`
              : 'Không có hồ sơ chờ duyệt'
          }
          meter={{ value: stats.artisans.approved, max: artisansTotal }}
          meterLabel={`${formatPercent(stats.artisans.approved, artisansTotal)} hồ sơ đã duyệt`}
          tone="secondary"
        />
      </section>

      <div className="dash-grid">
        <Card
          className="span-4"
          title="Trạng thái yêu cầu"
          subtitle={`${range.label} qua`}
        >
          <Donut
            slices={(Object.keys(QUOTE_STAGES) as Array<QuoteStage>).map(
              (stage) => ({
                key: stage,
                label: QUOTE_STAGES[stage],
                value: stats.stages[stage],
                color: STAGE_COLORS[stage],
              }),
            )}
            centerValue={formatNumber(quotes.current)}
            centerLabel="yêu cầu"
            caption={`Trạng thái các yêu cầu báo giá trong ${range.label} qua`}
          />
        </Card>

        <Card
          className="span-4"
          title="Yêu cầu theo tháng"
          subtitle="12 tháng gần nhất"
        >
          <Columns
            points={stats.monthly.map((month) => ({
              key: month.month,
              label: monthShort(month.month),
              title: monthLong(month.month),
              value: month.quotes,
            }))}
            format={formatNumber}
            unit="yêu cầu"
            caption="Số yêu cầu báo giá theo tháng, 12 tháng gần nhất"
          />
          <dl className="mini-stats">
            <MiniStat
              label="Tháng này"
              value={formatNumber(thisMonth?.quotes ?? 0)}
              trend={change(thisMonth?.quotes ?? 0, lastMonth?.quotes ?? 0)}
            />
            <MiniStat
              label="Tháng trước"
              value={formatNumber(lastMonth?.quotes ?? 0)}
            />
            <MiniStat
              label="Trung bình/tháng"
              value={new Intl.NumberFormat('vi-VN', {
                maximumFractionDigits: 1,
              }).format(average)}
            />
          </dl>
        </Card>

        <Card
          className="span-4"
          title="Doanh thu theo tháng"
          subtitle="12 tháng gần nhất"
        >
          <p className="hero-figure">
            {moneyParts(yearValue)[0]} <small>{moneyParts(yearValue)[1]}</small>
          </p>
          <p className="hero-figure__note">
            Từ {formatNumber(yearDelivered)} đơn sỉ và đơn lẻ, theo tháng giao
            hàng
          </p>
          <p className="hero-figure__note">
            Tổng doanh thu toàn thời gian: {formatPrice(revenue.allTimeValue)}
          </p>
          <Area
            points={stats.monthly.map((month) => ({
              key: month.month,
              label: monthShort(month.month),
              title: monthLong(month.month),
              value: month.value,
            }))}
            format={(value) => `${formatMoneyShort(value)} ₫`}
            caption="Doanh thu đơn đã giao theo tháng, 12 tháng gần nhất"
          />
        </Card>

        <Card
          className="span-4"
          title="Nhu cầu theo loại sản phẩm"
          subtitle={`Số lượng được hỏi · ${range.label} qua`}
        >
          <BarList
            rows={stats.productTypes.map((row) => ({
              key: row.productType,
              label: row.productType,
              value: row.quantity,
              note: `${formatNumber(row.quotes)} yêu cầu`,
            }))}
            format={formatNumber}
            caption="Tổng số lượng được hỏi theo loại sản phẩm"
          />
        </Card>

        <Card
          className="span-4"
          title="Phản hồi của nghệ nhân"
          subtitle={`Lời mời chào giá · ${range.label} qua`}
        >
          <SegmentBar
            parts={[
              {
                key: 'offered',
                label: 'Đã chào giá',
                value: stats.responses.offered,
                color: 'var(--viz-1)',
              },
              {
                key: 'declined',
                label: 'Từ chối',
                value: stats.responses.declined,
                color: 'var(--viz-2)',
              },
              {
                key: 'pending',
                label: 'Chưa phản hồi',
                value: stats.responses.pending,
                color: 'var(--viz-neutral)',
              },
            ]}
            caption="Phản hồi của nghệ nhân với lời mời chào giá"
          />
          <dl className="mini-stats">
            <MiniStat
              label="Lời mời"
              value={formatNumber(stats.responses.invited)}
            />
            <MiniStat
              label="Tỉ lệ phản hồi"
              value={formatPercent(
                stats.responses.offered + stats.responses.declined,
                stats.responses.invited,
              )}
            />
            <MiniStat
              label="Tỉ lệ chào giá"
              value={formatPercent(
                stats.responses.offered,
                stats.responses.invited,
              )}
            />
          </dl>
        </Card>

        <Card
          className="span-4"
          title="Ngân sách dự kiến"
          subtitle={`Số yêu cầu · ${range.label} qua`}
        >
          <BarList
            rows={budgets
              .map((budget) => ({
                key: budget,
                label: budget,
                value:
                  stats.budgets.find((row) => row.budget === budget)?.quotes ??
                  0,
              }))
              .filter(
                (row, _, all) => row.value > 0 || all.some((r) => r.value > 0),
              )}
            format={formatNumber}
            caption="Số yêu cầu theo mức ngân sách dự kiến"
          />
        </Card>

        <Card
          className="span-8"
          title="Nghệ nhân nổi bật"
          subtitle={`Xếp theo doanh thu đơn đã giao · ${range.label} qua`}
        >
          <TopArtisans stats={stats} />
        </Card>

        <Card
          className="span-4"
          title="Việc cần làm"
          subtitle={`${countOpen(stats)} trên 5 việc đang chờ`}
        >
          <Tasks stats={stats} />
        </Card>

        <Card
          className="span-8"
          title="Sắp đến hạn giao"
          subtitle="Đơn chưa hoàn tất, hạn giao trong 14 ngày tới hoặc đã quá hạn"
        >
          <Upcoming stats={stats} />
        </Card>

        <Card
          className="span-4"
          title="Cộng đồng làng nghề"
          subtitle="Toàn bộ thời gian"
        >
          <dl className="facts-grid">
            <Fact label="Khách hàng có tài khoản" value={stats.customers} />
            <Fact label="Xưởng đã lập hồ sơ" value={stats.workshops} />
            <Fact label="Sản phẩm đã đăng" value={stats.products} />
            <Fact label="Tin đã đăng" value={stats.notices.published} />
            <Fact label="Tin nháp" value={stats.notices.drafts} />
            <Fact label="Hồ sơ bị từ chối" value={stats.artisans.rejected} />
          </dl>
        </Card>
      </div>
    </div>
  )
}

/* ---------- Thành phần nhỏ ---------- */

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

const KPI_ICONS = {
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

function Delta({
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

function Fact({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{formatNumber(value)}</dd>
    </div>
  )
}

function RangePicker({ current }: { current: StatRange }) {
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

function TopArtisans({ stats }: { stats: AdminStats }) {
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

function countOpen(stats: AdminStats) {
  return Object.values(stats.tasks).filter((count) => count > 0).length
}

function Tasks({ stats }: { stats: AdminStats }) {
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
      text: 'yêu cầu cũ chưa phân bổ xưởng',
      done: 'Đã phân bổ hết yêu cầu cũ',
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

function Upcoming({ stats }: { stats: AdminStats }) {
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

function DownloadIcon() {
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

function csvCell(value: string | number) {
  const text = String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadReport(stats: AdminStats) {
  const range = STAT_RANGES[stats.range]
  const rows: Array<Array<string | number>> = [
    [
      'Báo cáo quản trị vCraft',
      `${range.label} đến ${formatDate(stats.today)}`,
    ],
    [],
    ['Chỉ số', 'Kỳ này', range.previous],
    [
      'Doanh thu đơn đã giao (đồng)',
      stats.revenue.value,
      stats.revenue.previousValue,
    ],
    ['Tổng doanh thu toàn thời gian (đồng)', stats.revenue.allTimeValue, ''],
    [
      'Doanh thu đơn cũ chưa có ngày giao (đồng)',
      stats.revenue.undatedValue,
      '',
    ],
    ['Yêu cầu báo giá', stats.quotes.current, stats.quotes.previous],
    ['Đơn đã chốt', stats.deals.current, stats.deals.previous],
    [
      'Giá trị đơn đã chốt (đồng)',
      stats.deals.value,
      stats.deals.previousValue,
    ],
    ['Sản phẩm được hỏi', stats.quotes.quantity, ''],
    [],
    ['Tháng', 'Yêu cầu', 'Số lượng', 'Đơn sỉ chốt', 'Doanh thu đã giao (đồng)'],
    ...stats.monthly.map((m) => [
      m.month,
      m.quotes,
      m.quantity,
      m.deals,
      m.value,
    ]),
    [],
    ['Loại sản phẩm', 'Yêu cầu', 'Số lượng'],
    ...stats.productTypes.map((r) => [r.productType, r.quotes, r.quantity]),
    [],
    [
      'Nghệ nhân',
      'Xưởng',
      'Được mời',
      'Chào giá',
      'Từ chối',
      'Trúng đơn',
      'Doanh thu đã giao (đồng)',
    ],
    ...stats.topArtisans.map((a) => [
      a.name,
      a.workshop ?? '',
      a.invited,
      a.offered,
      a.declined,
      a.won,
      a.value,
    ]),
  ]
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  // BOM để Excel đọc đúng tiếng Việt có dấu.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `vcraft-bao-cao-${stats.range}-${stats.today}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
