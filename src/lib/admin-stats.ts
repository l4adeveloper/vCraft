import type { RevenueStats } from './revenue'

/**
 * Kiểu dữ liệu và quy ước chung cho bảng điều khiển quản trị. Máy chủ tính số
 * liệu (`src/server/admin-stats.ts`), giao diện chỉ hiển thị.
 */

export const ADMIN_TABS = {
  overview: 'Tổng quan',
  quotes: 'Yêu cầu báo giá',
  artisans: 'Hộ gia đình',
  moderation: 'Kiểm duyệt',
  performance: 'Hiệu suất xưởng',
  notices: 'Tin cộng đồng',
  accounts: 'Tài khoản',
  settings: 'Cài đặt',
} as const

export type AdminTab = keyof typeof ADMIN_TABS

export const STAT_RANGES = {
  '30d': { label: '30 ngày', days: 30, previous: '30 ngày trước đó' },
  '90d': { label: '90 ngày', days: 90, previous: '90 ngày trước đó' },
  '12m': { label: '12 tháng', days: 365, previous: '12 tháng trước đó' },
} as const

export type StatRange = keyof typeof STAT_RANGES

export const DEFAULT_RANGE: StatRange = '30d'

export function isStatRange(value: unknown): value is StatRange {
  return typeof value === 'string' && Object.hasOwn(STAT_RANGES, value)
}

/**
 * Ba giai đoạn của một yêu cầu, gộp cả luồng chào giá trực tiếp lẫn luồng
 * phân bổ cũ: chờ chào giá → đang thực hiện → hoàn tất.
 */
export const QUOTE_STAGES = {
  waiting: 'Chờ chốt đơn',
  active: 'Đang thực hiện',
  done: 'Đã giao, hoàn tất',
} as const

export type QuoteStage = keyof typeof QUOTE_STAGES

export interface MonthPoint {
  /** "YYYY-MM" theo giờ Việt Nam. */
  month: string
  quotes: number
  quantity: number
  deals: number
  /** Doanh thu đơn sỉ và đơn lẻ đã giao trong tháng, đồng. */
  value: number
}

export interface TopArtisan {
  email: string
  name: string
  workshop: string | null
  invited: number
  offered: number
  declined: number
  won: number
  value: number
}

export interface UpcomingDeadline {
  id: string
  code: string
  name: string
  organization: string
  productType: string
  quantity: number
  deadline: string
  stateLabel: string
}

export interface AdminStats {
  revenue: RevenueStats
  range: StatRange
  /** Ngày lập báo cáo theo giờ Việt Nam, "YYYY-MM-DD". */
  today: string
  quotes: {
    current: number
    previous: number
    quantity: number
    /** Yêu cầu đã có ít nhất một chào giá hoặc đã được phân bổ. */
    answered: number
  }
  deals: {
    current: number
    previous: number
    value: number
    previousValue: number
    done: number
  }
  responses: {
    invited: number
    offered: number
    declined: number
    pending: number
  }
  artisans: { pending: number; approved: number; rejected: number }
  workshops: number
  products: number
  customers: number
  notices: { published: number; drafts: number }
  stages: Record<QuoteStage, number>
  monthly: Array<MonthPoint>
  productTypes: Array<{ productType: string; quotes: number; quantity: number }>
  budgets: Array<{ budget: string; quotes: number }>
  topArtisans: Array<TopArtisan>
  upcoming: Array<UpcomingDeadline>
  tasks: {
    pendingArtisans: number
    unallocated: number
    dueSoon: number
    staleRequests: number
    draftNotices: number
  }
}

const compact = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

/** 1 250 000 000 → "1,3 tỷ"; 48 500 000 → "48,5 triệu". */
export function formatMoneyShort(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1e9) return `${compact.format(value / 1e9)} tỷ`
  if (abs >= 1e6) return `${compact.format(value / 1e6)} triệu`
  if (abs >= 1e3) return `${compact.format(value / 1e3)} nghìn`
  return compact.format(value)
}

/** Tách số và đơn vị để hiển thị số lớn, đơn vị nhỏ: ["831,8", "triệu ₫"]. */
export function moneyParts(value: number): [string, string] {
  const [number, word = ''] = formatMoneyShort(value).split(' ')
  return [number, `${word} ₫`.trim()]
}

export function formatPercent(part: number, whole: number): string {
  if (!whole) return '0%'
  return `${compact.format((part / whole) * 100)}%`
}

/** Mức thay đổi so với kỳ trước; `null` khi kỳ trước bằng 0. */
export function change(current: number, previous: number): number | null {
  if (!previous) return null
  return (current - previous) / previous
}

const MONTH_LABEL = [
  'Th1',
  'Th2',
  'Th3',
  'Th4',
  'Th5',
  'Th6',
  'Th7',
  'Th8',
  'Th9',
  'Th10',
  'Th11',
  'Th12',
]

/** "2026-11" → "Th11". */
export function monthShort(month: string): string {
  return MONTH_LABEL[Number(month.slice(5, 7)) - 1] ?? month
}

/** "2026-11" → "tháng 11/2026". */
export function monthLong(month: string): string {
  return `tháng ${Number(month.slice(5, 7))}/${month.slice(0, 4)}`
}

/** Một dòng trong bảng hiệu suất xưởng. */
export interface WorkshopPerformance {
  email: string
  name: string
  workshop: string | null
  workshopId: string | null
  invited: number
  responded: number
  offered: number
  won: number
  delivered: number
  value: number
  /** Số giờ trung bình từ lúc nhận yêu cầu đến lần phản hồi đầu; `null` nếu chưa có dữ liệu. */
  responseHours: number | null
  /** Lời mời chưa phản hồi quá 3 ngày trong khi khách vẫn đang chờ. */
  overdue: number
  products: number
  views: number
  lastSignInAt: string | null
}
