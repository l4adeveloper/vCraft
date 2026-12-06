import type { QuoteInput, QuoteReceipt } from '#/data/types'
import type { Values } from '#/lib/quote'

export const QUOTATION_STATES = {
  draft: 'Bản nháp',
  sent: 'Đã gửi đến xưởng',
  bidding: 'Đang nhận chào giá',
  accepted: 'Khách đã chấp nhận',
  'in-production': 'Đang sản xuất',
  delivered: 'Đã giao hàng',
} as const

export type QuotationState = Exclude<keyof typeof QUOTATION_STATES, 'draft'>

export function canBid(state: QuotationState) {
  return state === 'sent' || state === 'bidding'
}

export type QuoteSubmission = QuoteInput & {
  targetUnitPrice: number
}

/** Bản nháp yêu cầu báo giá lưu trong tài khoản khách hàng. */
export interface QuoteDraft {
  id: string
  /** Lần lưu gần nhất (ISO). */
  savedAt: string
  values: Values
  /** Đơn giá đề xuất như khách đã nhập; rỗng nếu chưa nhập. */
  targetPrice: string
  productId: string | null
  productName: string | null
}

/** Biên nhận khi gửi yêu cầu: số xưởng nhận và yêu cầu có khớp năng lực xưởng không. */
export type SentQuote = QuoteReceipt & {
  recipients: number
  /** `false` khi chưa xưởng nào nhận làm loại này nên yêu cầu đến mọi xưởng đã duyệt. */
  matched: boolean
}

export interface WorkshopOffer {
  invitationId: string
  artisanName: string
  workshopName: string | null
  unitPrice: number
  completionDate: string
  version: number
  available: boolean
}

/** Một lần xưởng cập nhật tiến độ đơn đã chốt. */
export interface ProgressEntry {
  id: string
  stage: string
  note: string
  photoUrls: Array<string>
  percent: number | null
  createdAt: string
}

export interface QuoteAssignment {
  invitationId: string
  artisanName: string
  workshopName: string | null
  quantity: number
  unitPrice: number
  completionDate: string
  state: 'proposed' | 'accepted' | 'in-production' | 'delivered'
  available: boolean
  progress: Array<ProgressEntry>
}

/** Gợi ý công đoạn khi cập nhật tiến độ; xưởng vẫn được ghi công đoạn khác. */
export const PROGRESS_STAGES = [
  'Chuẩn bị nguyên liệu',
  'Tạo hình',
  'Phơi khô',
  'Vẽ, trang trí',
  'Tráng men',
  'Nung gốm',
  'Kiểm tra chất lượng',
  'Đóng gói',
  'Sẵn sàng giao',
]

export const MAX_PROGRESS_PHOTOS = 4

export interface DirectQuote {
  state: QuotationState
  acceptedInvitationId: string | null
  offers: Array<WorkshopOffer>
  sentCount: number
  declinedCount: number
  progress: Array<ProgressEntry>
  allocationPlan: boolean
  allocationVersion: number
  assignments: Array<QuoteAssignment>
}

export function isQuoteDeclined(quote: DirectQuote) {
  return (
    canBid(quote.state) &&
    quote.sentCount > 0 &&
    quote.declinedCount === quote.sentCount
  )
}

export interface ArtisanInvitation extends QuoteReceipt {
  state: QuotationState
  selected: boolean
  response: 'pending' | 'offered' | 'declined'
  unitPrice: number | null
  completionDate: string | null
  targetUnitPrice: number
  hidden: boolean
  version: number
  customization: string
  productName: string | null
  /** Tiến độ đã cập nhật; chỉ có khi khách chọn xưởng này. */
  progress: Array<ProgressEntry>
  totalQuantity: number
  allocatedQuantity: number | null
}

export type QuotationAction =
  | { action: 'delete'; id: string }
  | { action: 'choose'; id: string; invitationId: string; version: number }
  | { action: 'accept-allocation'; id: string; version: number }
  | {
      action: 'offer'
      id: string
      unitPrice: number
      completionDate: string
      version: number
    }
  | { action: 'decline' | 'restore' | 'hide'; id: string; version: number }
  | { action: 'start' | 'deliver'; id: string }
  | {
      action: 'progress'
      id: string
      stage: string
      note: string
      percent: number | null
      photoUrls: Array<string>
    }

export function validUnitPrice(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= 1_000_000_000
  )
}
