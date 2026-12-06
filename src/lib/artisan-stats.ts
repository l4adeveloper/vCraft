import type { StatRange } from './admin-stats'
import type { RevenueStats } from './revenue'

/** Các mục trong khu làm việc của nghệ nhân. */
export const ARTISAN_TABS = {
  overview: 'Tổng quan',
  account: 'Tài khoản',
  quotes: 'Yêu cầu báo giá',
  orders: 'Đơn hàng',
  products: 'Sản phẩm',
  batches: 'Lô sản xuất',
  profile: 'Hồ sơ xưởng',
} as const
export type ArtisanTab = keyof typeof ARTISAN_TABS

export interface ArtisanMonth {
  month: string
  invited: number
  won: number
  /** Doanh thu theo ngày giao, gồm cả đơn sỉ và đơn lẻ. */
  value: number
}

export interface ArtisanUpcoming {
  id: string
  code: string
  productType: string
  quantity: number
  deadline: string
  completionDate: string | null
  state: 'accepted' | 'in-production'
  unitPrice: number
  /** Phần trăm hoàn thành ở lần cập nhật tiến độ gần nhất. */
  percent: number | null
}

export interface ArtisanStats {
  revenue: RevenueStats
  range: StatRange
  today: string
  invitations: {
    current: number
    previous: number
    offered: number
    declined: number
    pending: number
    quantity: number
  }
  won: {
    current: number
    previous: number
    /** Giá trị đơn sỉ đã chốt, chưa phải doanh thu đã giao. */
    value: number
    previousValue: number
    delivered: number
  }
  /** Trung bình đơn giá xưởng chào so với đơn giá khách đề xuất (1 = bằng nhau). */
  offerVsTarget: number | null
  monthly: Array<ArtisanMonth>
  productTypes: Array<{
    productType: string
    invitations: number
    quantity: number
  }>
  /** Đơn mua lẻ ở giá niêm yết trong kỳ (đã được xưởng xác nhận). */
  retail: {
    current: number
    /** Giá trị đơn lẻ đã nhận, chưa phải doanh thu đã giao. */
    value: number
    previousValue: number
    delivered: number
  }
  views: {
    products: number
    previousProducts: number
    scans: number
    previousScans: number
    batchViews: number
    top: Array<{ id: string; name: string; views: number }>
  }
  tasks: {
    retailPlaced: number
    unanswered: number
    toStart: number
    dueSoon: number
    staleProgress: number
    untyped: number
    outOfStock: number
    moderated: number
    profileGaps: Array<string>
  }
  upcoming: Array<ArtisanUpcoming>
  catalog: { products: number; hidden: number; batches: number }
}
