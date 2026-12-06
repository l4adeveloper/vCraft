import { formatNumber } from './format'
import type { StockStatus } from './artisan'
import type { ProgressEntry } from './quotation'

/** Đơn mua lẻ ở giá niêm yết: kiểu dữ liệu và quy tắc dùng chung. */

export const RETAIL_STATUSES = {
  placed: 'Chờ xưởng xác nhận',
  confirmed: 'Xưởng đã xác nhận',
  'in-production': 'Đang chuẩn bị',
  delivered: 'Đã giao hàng',
  declined: 'Xưởng từ chối',
  cancelled: 'Đã hủy',
} as const
export type RetailStatus = keyof typeof RETAIL_STATUSES

/** Số lượng tối đa một đơn lẻ khi xưởng không khai số hàng sẵn có. */
export const MAX_RETAIL_QUANTITY = 50

/** Số hàng sẵn có, tách riêng với giới hạn số lượng của một đơn mua lẻ. */
export function stockQuantityLabel(
  product: {
    stockStatus: StockStatus
    stockQuantity: number | null
  },
  unit = 'sản phẩm',
) {
  if (product.stockStatus === 'made-to-order') return 'Làm theo đơn'
  if (product.stockStatus === 'out-of-stock') return `0 ${unit}`
  return product.stockQuantity === null
    ? 'Chưa cập nhật'
    : `${formatNumber(product.stockQuantity)} ${unit}`
}

/**
 * Số lượng tối đa khách đặt lẻ được. 0 nghĩa là không đặt được (hết hàng).
 * Hàng có khai số lượng thì không vượt quá số sẵn có.
 */
export function retailLimit(product: {
  stockStatus: StockStatus
  stockQuantity: number | null
}) {
  if (product.stockStatus === 'out-of-stock') return 0
  if (product.stockStatus === 'in-stock' && product.stockQuantity !== null)
    return Math.min(product.stockQuantity, MAX_RETAIL_QUANTITY)
  return MAX_RETAIL_QUANTITY
}

export interface RetailContact {
  name: string
  phone: string
  address: string
  note: string
}

export interface RetailOrder {
  id: string
  code: string
  productId: string | null
  productName: string
  variantName: string | null
  checkoutId: string | null
  photoUrl: string
  unitPrice: number
  quantity: number
  status: RetailStatus
  completionDate: string | null
  declineReason: string | null
  createdAt: string
  contact: RetailContact
  workshopName: string
  progress: Array<ProgressEntry>
}

export type RetailAction =
  | { action: 'cancel'; id: string }
  | { action: 'confirm'; id: string; completionDate: string }
  | { action: 'decline'; id: string; reason: string }
  | { action: 'start' | 'deliver'; id: string }
  | {
      action: 'progress'
      id: string
      stage: string
      note: string
      percent: number | null
      photoUrls: Array<string>
    }
