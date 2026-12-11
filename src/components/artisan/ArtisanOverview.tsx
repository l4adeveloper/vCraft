import { Link } from '@tanstack/react-router'
import {
  STAT_RANGES,
  change,
  formatMoneyShort,
  formatPercent,
  moneyParts,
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
import { Card, Kpi, MiniStat } from '#/components/admin/dash-parts'
import { Area, BarList, Columns, SegmentBar } from '#/components/admin/charts'
import type { ArtisanStats, ArtisanTab } from '#/lib/artisan-stats'
import type { StatRange } from '#/lib/admin-stats'
import type { ReactNode } from 'react'

const STATE_LABELS = {
  accepted: 'Chờ bắt đầu',
  'in-production': 'Đang sản xuất',
} as const

export function ArtisanOverview({
  stats,
  name,
  notices,
}: {
  stats: ArtisanStats
  name: string
  notices: ReactNode
}) {
  const range = STAT_RANGES[stats.range]
  const { invitations, won, views, revenue } = stats
  const answered = invitations.offered + invitations.declined
  const yearValue = stats.monthly.reduce((sum, month) => sum + month.value, 0)
  const yearWon = stats.monthly.reduce((sum, month) => sum + month.won, 0)
  const thisMonth = stats.monthly.at(-1)
  const lastMonth = stats.monthly.at(-2)

  return (
    <div className="overview">
      <header className="dash-head">
        <div>
          <h1>Chào {name}</h1>
          <p>
            Tình hình xưởng trong {range.label} qua · số liệu đến ngày{' '}
            {formatDate(stats.today)}
          </p>
        </div>
        <div className="dash-head__actions">
          <RangePicker current={stats.range} />
          <a className="dash-btn dash-btn--ghost" href="/api/artisan-orders">
            Tải CSV đơn hàng
          </a>
          <Link
            className="dash-btn dash-btn--primary"
            to="/artisan"
            search={{ tab: 'products' }}
          >
            + Đăng sản phẩm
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
          label="Yêu cầu nhận được"
          value={formatNumber(invitations.current)}
          note={`${formatNumber(invitations.quantity)} sản phẩm được hỏi`}
          delta={change(invitations.current, invitations.previous)}
          since={range.previous}
          meter={{ value: answered, max: invitations.current }}
          meterLabel={`${formatPercent(answered, invitations.current)} đã phản hồi`}
        />
        <Kpi
          icon="rate"
          label="Tỉ lệ được chọn"
          value={formatPercent(won.current, invitations.offered)}
          note={`${formatNumber(won.current)}/${formatNumber(invitations.offered)} chào giá đã gửi`}
          meter={{ value: won.current, max: invitations.offered }}
          meterLabel={
            stats.offerVsTarget === null
              ? 'Chưa có chào giá trong kỳ'
              : `Giá chào bằng ${Math.round(stats.offerVsTarget * 100)}% giá khách đề xuất`
          }
        />
        <Kpi
          icon="views"
          label="Lượt xem sản phẩm"
          value={formatNumber(views.products)}
          note={`${formatNumber(views.scans)} lượt quét QR lô`}
          delta={change(views.products, views.previousProducts)}
          since={range.previous}
          meter={{
            value: stats.catalog.products - stats.catalog.hidden,
            max: stats.catalog.products,
          }}
          meterLabel={`${formatNumber(stats.catalog.products - stats.catalog.hidden)}/${formatNumber(stats.catalog.products)} sản phẩm đang hiện`}
          tone="secondary"
        />
      </section>

      <div className="dash-grid">
        <Card
          className="span-4"
          title="Việc cần làm"
          subtitle="Cập nhật theo thời gian thực"
        >
          <Tasks stats={stats} />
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
              value: month.invited,
            }))}
            format={formatNumber}
            unit="yêu cầu"
            caption="Số yêu cầu xưởng nhận được theo tháng"
          />
          <dl className="mini-stats">
            <MiniStat
              label="Tháng này"
              value={formatNumber(thisMonth?.invited ?? 0)}
              trend={change(thisMonth?.invited ?? 0, lastMonth?.invited ?? 0)}
            />
            <MiniStat
              label="Tháng trước"
              value={formatNumber(lastMonth?.invited ?? 0)}
            />
            <MiniStat
              label="Đơn sỉ nhận, 12 tháng"
              value={formatNumber(yearWon)}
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
            Gồm đơn sỉ và đơn lẻ đã giao, theo tháng giao hàng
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
            caption="Doanh thu đơn đã giao theo tháng"
          />
        </Card>

        <Card
          className="span-4"
          title="Phản hồi của xưởng"
          subtitle={`Lời mời chào giá · ${range.label} qua`}
        >
          <SegmentBar
            parts={[
              {
                key: 'offered',
                label: 'Đã chào giá',
                value: invitations.offered,
                color: 'var(--viz-1)',
              },
              {
                key: 'declined',
                label: 'Từ chối',
                value: invitations.declined,
                color: 'var(--viz-2)',
              },
              {
                key: 'pending',
                label: 'Chưa phản hồi',
                value: invitations.pending,
                color: 'var(--viz-neutral)',
              },
            ]}
            caption="Phản hồi của xưởng với các yêu cầu báo giá"
          />
          <dl className="mini-stats">
            <MiniStat
              label="Tỉ lệ phản hồi"
              value={formatPercent(answered, invitations.current)}
            />
            <MiniStat
              label="Tỉ lệ chào giá"
              value={formatPercent(invitations.offered, invitations.current)}
            />
          </dl>
        </Card>

        <Card
          className="span-4"
          title="Nhu cầu theo loại sản phẩm"
          subtitle={`Số lượng khách hỏi · ${range.label} qua`}
        >
          <BarList
            rows={stats.productTypes.map((row) => ({
              key: row.productType,
              label: row.productType,
              value: row.quantity,
              note: `${formatNumber(row.invitations)} yêu cầu`,
            }))}
            format={formatNumber}
            caption="Tổng số lượng khách hỏi theo loại sản phẩm"
          />
        </Card>

        <Card
          className="span-4"
          title="Sản phẩm được xem nhiều"
          subtitle={`${range.label} qua · ${formatNumber(views.batchViews)} lượt xem trang lô`}
        >
          {views.top.length ? (
            <BarList
              rows={views.top.map((row) => ({
                key: row.id,
                label: row.name,
                value: row.views,
              }))}
              format={formatNumber}
              caption="Lượt xem trang sản phẩm"
            />
          ) : (
            <p className="dash-empty">Chưa có lượt xem nào trong kỳ</p>
          )}
        </Card>

        <Card
          className="span-8"
          title="Đơn sắp đến hạn"
          subtitle="Đơn khách đã chọn xưởng, chưa giao"
        >
          <Upcoming stats={stats} />
        </Card>

        <Card className="span-4" title="Tin từ Ban quản lý">
          {notices}
        </Card>
      </div>
    </div>
  )
}

function RangePicker({ current }: { current: StatRange }) {
  return (
    <nav className="range-picker" aria-label="Khoảng thời gian thống kê">
      {(Object.keys(STAT_RANGES) as Array<StatRange>).map((range) => (
        <Link
          key={range}
          to="/artisan"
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

function Tasks({ stats }: { stats: ArtisanStats }) {
  const { tasks } = stats
  const items: Array<{
    key: string
    count: number
    text: string
    done: string
    tab: Exclude<ArtisanTab, 'overview'>
  }> = [
    {
      key: 'retail',
      count: tasks.retailPlaced,
      text: 'đơn mua lẻ chờ xác nhận',
      done: 'Đã xác nhận mọi đơn mua lẻ',
      tab: 'orders',
    },
    {
      key: 'unanswered',
      count: tasks.unanswered,
      text: 'yêu cầu chưa chào giá',
      done: 'Đã phản hồi mọi yêu cầu',
      tab: 'quotes',
    },
    {
      key: 'start',
      count: tasks.toStart,
      text: 'đơn khách đã chọn, chờ bắt đầu sản xuất',
      done: 'Không có đơn chờ bắt đầu',
      tab: 'orders',
    },
    {
      key: 'due',
      count: tasks.dueSoon,
      text: 'đơn cần xong trong 7 ngày tới',
      done: 'Không có đơn sắp đến hạn',
      tab: 'orders',
    },
    {
      key: 'progress',
      count: tasks.staleProgress,
      text: 'đơn đang làm chưa cập nhật tiến độ tuần này',
      done: 'Khách đã thấy tiến độ mới của mọi đơn',
      tab: 'orders',
    },
    {
      key: 'moderated',
      count: tasks.moderated,
      text: 'nội dung bị Ban quản lý ẩn, cần sửa',
      done: 'Không có nội dung bị ẩn',
      tab: 'products',
    },
    {
      key: 'untyped',
      count: tasks.untyped + tasks.outOfStock,
      text: 'sản phẩm chưa phân loại hoặc hết hàng',
      done: 'Sản phẩm đã đủ thông tin',
      tab: 'products',
    },
  ]
  return (
    <ul className="tasks">
      {items.map((item) => (
        <li key={item.key} className={cx(item.count === 0 && 'is-done')}>
          <TaskBox done={item.count === 0} />
          {item.count === 0 ? (
            <span>{item.done}</span>
          ) : (
            <Link to="/artisan" search={{ tab: item.tab }} preload={false}>
              <strong>{formatNumber(item.count)}</strong> {item.text}
            </Link>
          )}
        </li>
      ))}
      <li className={cx(tasks.profileGaps.length === 0 && 'is-done')}>
        <TaskBox done={tasks.profileGaps.length === 0} />
        {tasks.profileGaps.length ? (
          <Link to="/artisan" search={{ tab: 'profile' }} preload={false}>
            Hồ sơ còn thiếu {tasks.profileGaps.join(', ')}
          </Link>
        ) : (
          <span>Hồ sơ xưởng đã đầy đủ</span>
        )}
      </li>
    </ul>
  )
}

function TaskBox({ done }: { done: boolean }) {
  return (
    <span className="tasks__box" aria-hidden="true">
      {done && (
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
  )
}

function Upcoming({ stats }: { stats: ArtisanStats }) {
  if (!stats.upcoming.length) {
    return <p className="dash-empty">Chưa có đơn nào đang chờ giao</p>
  }
  return (
    <div className="table-scroll">
      <table className="dash-table">
        <thead>
          <tr>
            <th scope="col">Mã</th>
            <th scope="col">Sản phẩm</th>
            <th scope="col" className="num">
              Số lượng
            </th>
            <th scope="col">Hẹn xong</th>
            <th scope="col">Tiến độ</th>
          </tr>
        </thead>
        <tbody>
          {stats.upcoming.map((row) => {
            const due = row.completionDate ?? row.deadline
            const left = daysBetween(stats.today, due) - 1
            return (
              <tr key={row.id}>
                <td>
                  <Link
                    className="code-link"
                    to="/artisan"
                    search={{ tab: 'orders', order: row.id }}
                    hash={`order-${row.id}`}
                    preload={false}
                  >
                    {row.code.slice(0, 9)}…
                  </Link>
                </td>
                <td>{row.productType}</td>
                <td className="num">{formatNumber(row.quantity)}</td>
                <td>
                  <span className="cell-stack">
                    {formatDate(due)}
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
                  <span className="cell-stack">
                    <span className="pill">{STATE_LABELS[row.state]}</span>
                    {row.percent !== null && (
                      <small>{row.percent}% hoàn thành</small>
                    )}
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
