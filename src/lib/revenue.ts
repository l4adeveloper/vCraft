/** Doanh thu chỉ được ghi nhận từ đơn đã giao, gồm cả mua lẻ và mua sỉ. */
export interface RevenueStats {
  value: number
  previousValue: number
  orders: number
  wholesaleOrders: number
  retailOrders: number
  allTimeValue: number
  allTimeOrders: number
  /** Đơn cũ đã giao nhưng chưa có ngày giao: chỉ cộng vào tổng toàn thời gian. */
  undatedValue: number
  undatedOrders: number
  /** Số đơn duy nhất trong toàn bộ cửa sổ 12 tháng của biểu đồ. */
  chartOrders: number
  monthly: Array<{ month: string; value: number; orders: number }>
}
