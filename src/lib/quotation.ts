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
  unitPrice: number
  completionDate: string
  version: number
  available: boolean
}

export interface DirectQuote {
  state: QuotationState
  acceptedInvitationId: string | null
  offers: Array<WorkshopOffer>
  sentCount: number
  declinedCount: number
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
}

export type QuotationAction =
  | { action: 'delete'; id: string }
  | { action: 'choose'; id: string; invitationId: string; version: number }
  | {
      action: 'offer'
      id: string
      unitPrice: number
      completionDate: string
      version: number
    }
  | { action: 'decline' | 'restore' | 'hide'; id: string; version: number }
  | { action: 'start' | 'deliver'; id: string }

export function validUnitPrice(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= 1_000_000_000
  )
}
