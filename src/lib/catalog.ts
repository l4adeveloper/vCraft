import { BUDGETS, PRODUCT_TYPES } from './quote'

/** Danh mục Ban quản lý chỉnh được: loại sản phẩm và mức ngân sách dự kiến. */
export interface Catalog {
  productTypes: Array<string>
  budgets: Array<string>
}

/** Mức ngân sách luôn có, dùng khi khách chưa chọn. */
export const UNKNOWN_BUDGET = 'Chưa xác định'

export const DEFAULT_CATALOG: Catalog = {
  productTypes: [...PRODUCT_TYPES],
  budgets: [...BUDGETS],
}

export const CATALOG_LIMITS = {
  types: 20,
  budgets: 10,
  length: 40,
} as const

export interface ProductCatalogSearch {
  workshop?: string
  type?: string
  page?: number
}

export function readProductCatalogSearch({
  workshop,
  type,
  page,
}: Record<string, unknown>): ProductCatalogSearch {
  return {
    workshop:
      workshop === undefined || typeof workshop === 'string' ? workshop : '',
    type:
      typeof type === 'string' && type.length <= CATALOG_LIMITS.length
        ? type.trim() || undefined
        : undefined,
    page:
      typeof page === 'number' && Number.isSafeInteger(page) && page > 1
        ? page
        : undefined,
  }
}
