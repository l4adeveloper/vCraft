/** Kiểu dùng chung cho ảnh đi kèm mã nguồn và yêu cầu báo giá. */

/** Ảnh trong `assets/photos/<key>.webp`. Thiếu tệp thì giao diện hiện khung thay thế. */
export interface ImageAsset {
  key: string
  alt: string
  width: number
  height: number
  caption?: string
}

export const QUOTE_STATUSES = {
  new: 'Mới tiếp nhận',
  'in-progress': 'Đang xử lý',
  completed: 'Hoàn tất',
} as const

export type QuoteStatus = keyof typeof QUOTE_STATUSES

export interface QuoteInput {
  productType: string
  quantity: number
  deadline: string
  budget: string
  customization: string
  name: string
  organization: string
  email: string
  phone: string
  productId?: string
}

export interface QuoteReceipt {
  id: string
  code: string
  quantity: number
  productType: string
  deadline: string
}

export interface QuoteAllocation {
  workshopId: string
  quantity: number
}

export interface AdminQuote extends QuoteInput, QuoteReceipt {
  createdAt: string
  status: QuoteStatus
  allocations: Array<QuoteAllocation>
  version: number
}
