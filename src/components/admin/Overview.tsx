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
import { formatDate, formatNumber, formatPrice } from '#/lib/format'
import { RevenueHistoryNotice } from '#/components/orders/RevenueHistoryNotice'
import { useCatalog } from '#/lib/use-catalog'
import { Area, BarList, Columns, Donut, SegmentBar } from './charts'
import type { AdminStats, QuoteStage } from '#/lib/admin-stats'
import { Card, Fact, Kpi, MiniStat } from './dash-parts'
import { downloadReport } from './overview-report'
import {
  DownloadIcon,
  RangePicker,
  Tasks,
  TopArtisans,
  Upcoming,
  countOpen,
} from './overview-widgets'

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
  const yearDelivered = revenue.chartOrders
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
