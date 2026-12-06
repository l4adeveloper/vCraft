import { formatNumber, formatPrice } from '#/lib/format'
import type { RevenueStats } from '#/lib/revenue'

export function RevenueHistoryNotice({ revenue }: { revenue: RevenueStats }) {
  if (!revenue.undatedOrders) return null
  return (
    <p className="notice revenue-history-notice" role="note">
      Tổng doanh thu bao gồm {formatNumber(revenue.undatedOrders)} đơn cũ đã
      giao ({formatPrice(revenue.undatedValue)}) chưa có ngày giao thực tế. Các
      đơn này chưa được xếp vào doanh thu theo kỳ hoặc biểu đồ theo tháng.
    </p>
  )
}
