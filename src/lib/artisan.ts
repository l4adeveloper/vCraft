import type { QuoteReceipt, QuoteStatus } from '#/data/types'
import type { MapPosition } from '#/lib/village-map'
import type { WorkshopOpeningHours } from '#/lib/workshop-hours'

export const PRODUCTION_STAGES = [
  'Nhào đất',
  'Vuốt tạo hình',
  'Nung gốm',
  'Hoàn thiện',
] as const

export const MAX_UNIT_PRICE = 1_000_000_000
export const MAX_STOCK_QUANTITY = 10_000_000
export const MAX_PRODUCT_VARIANTS = 20
export interface ProductVariant {
  id: string
  name: string
  price: number
  stockStatus: StockStatus
  stockQuantity: number | null
}
export const MAX_WORKSHOP_PHOTOS = 4
/** Ảnh bìa và tối đa 5 ảnh phụ cho mỗi sản phẩm. */
export const MAX_PRODUCT_PHOTOS = 6
export const MAX_IMAGE_URL_LENGTH = 1024
export const MIN_LOCATION_QUERY_LENGTH = 3
export const MAX_LOCATION_QUERY_LENGTH = 160
export const MAX_WORKSHOP_ADDRESS_LENGTH = 320

export function parseHttpsImageUrl(value: unknown) {
  if (typeof value !== 'string' || /\0|\p{Surrogate}/u.test(value)) return null
  const text = value.trim()
  if (
    text.length > MAX_IMAGE_URL_LENGTH ||
    !/^https:\/\//i.test(text) ||
    /[\s\\]/u.test(text)
  )
    return null
  try {
    const url = new URL(text)
    return url.protocol === 'https:' && !url.username && !url.password
      ? text
      : null
  } catch {
    return null
  }
}

export interface WorkshopLocation {
  position: MapPosition
  address: string | null
}

export interface WorkshopLocationSuggestion extends WorkshopLocation {
  address: string
}

export interface PublicWorkshopLocation extends WorkshopLocation {
  id: string
  name: string
  openingHours: WorkshopOpeningHours | null
  /** Hoạt động trải nghiệm xưởng mở cho khách; rỗng nếu không có. */
  experience: string
  productTypes: Array<string>
  productCount: number
}

export const MAX_EXPERIENCE_LENGTH = 300

export interface WorkshopProfile {
  id: string
  name: string
  history: string
  photoUrls: Array<string>
  certificates: string
  location: WorkshopLocation | null
  openingHours: WorkshopOpeningHours | null
  /** Loại sản phẩm xưởng nhận làm, theo danh mục của form báo giá. */
  productTypes: Array<string>
  experience: string
  /** Lý do Ban quản lý ẩn xưởng; `null` nếu không bị ẩn. */
  moderationNote?: string | null
  /** Xưởng đã sửa hồ sơ sau khi bị ẩn, đang chờ xem lại. */
  resubmitted?: boolean
}

/* ---------- Lô sản xuất và truy xuất nguồn gốc ---------- */

export const MAX_BATCH_MILESTONES = 12
export const MAX_MILESTONE_PHOTOS = 4
export const MAX_STAGE_LENGTH = 80
export const MAX_MILESTONE_NOTE_LENGTH = 400

/** Mã công khai của lô: "LO-" và 8 ký tự Crockford Base32 (không có I, L, O, U). */
export const BATCH_CODE_PATTERN = /^LO-[0-9A-HJKMNP-TV-Z]{8}$/

export function normalizeBatchCode(value: unknown) {
  if (typeof value !== 'string') return null
  const code = value.trim().toUpperCase()
  return BATCH_CODE_PATTERN.test(code) ? code : null
}

/** Một mốc trong vòng đời của lô: công đoạn, ngày làm và ảnh minh chứng. */
export interface BatchMilestone {
  stage: string
  date: string
  note: string
  photoUrls: Array<string>
}

export interface ProductionBatch {
  id: string
  code: string
  name: string
  journal: Array<BatchMilestone>
  productCount: number
}

/** Lô kèm đường dẫn công khai và mã QR (SVG) trỏ tới đường dẫn đó. */
export interface BatchWithQr extends ProductionBatch {
  url: string
  qrSvg: string
}

export interface ArtisanProduct {
  id: string
  name: string
  description: string
  price: number
  /** Ảnh bìa, dùng trong danh sách, giỏ hàng và đơn. */
  photoUrl: string
  /** Ảnh phụ hiện trong bộ ảnh của trang sản phẩm. */
  galleryUrls: Array<string>
  batchId: string
  /** `null` với sản phẩm đăng trước khi có phân loại. */
  productType: string | null
  /** Số lượng đặt tối thiểu cho một đơn sỉ. */
  minOrder: number
  /** Số ngày làm một đơn, nếu xưởng khai. */
  leadTimeDays: number | null
  stockStatus: StockStatus
  /** Hàng có thể bán ngay; `null` khi chưa khai hoặc chỉ làm theo đơn. */
  stockQuantity: number | null
  /** Có lựa chọn thì giá và tồn kho được quản lý riêng theo từng lựa chọn. */
  variants: Array<ProductVariant>
  stockVersion: number
  /** Xưởng tạm ẩn khỏi cửa hàng. */
  hidden: boolean
  /** Lý do Ban quản lý ẩn sản phẩm; `null` nếu không bị ẩn. */
  moderationNote: string | null
  /** Xưởng đã sửa sau khi bị ẩn, đang chờ Ban quản lý xem lại. */
  resubmitted: boolean
}

export const STOCK_STATUSES = {
  'in-stock': 'Còn hàng',
  'made-to-order': 'Làm theo đơn',
  'out-of-stock': 'Tạm hết hàng',
} as const
export type StockStatus = keyof typeof STOCK_STATUSES

/** Trường quản lý nội bộ, không gửi ra trang công khai. */
type PrivateProductFields = 'hidden' | 'moderationNote' | 'resubmitted'

type PublicWorkshop = Omit<
  WorkshopProfile,
  | 'location'
  | 'openingHours'
  | 'productTypes'
  | 'experience'
  | 'moderationNote'
  | 'resubmitted'
>

export interface PublicArtisanProduct extends Omit<
  ArtisanProduct,
  'batchId' | PrivateProductFields
> {
  workshop: PublicWorkshop
  batch: Pick<BatchWithQr, 'code' | 'name' | 'journal' | 'url' | 'qrSvg'>
}

/** Trang công khai của một lô, mở khi khách quét mã QR. */
export interface PublicBatch extends Omit<BatchWithQr, 'id' | 'productCount'> {
  createdAt: string
  workshop: PublicWorkshop
  products: Array<Pick<ArtisanProduct, 'id' | 'name' | 'price' | 'photoUrl'>>
}

export interface QuoteReply {
  workshopId: string
  workshopName: string
  message: string
  unitPrice: number | null
  quantity: number
}

export interface ArtisanQuote extends QuoteReceipt {
  budget: string
  customization: string
  productName: string | null
  status: QuoteStatus
  allocatedQuantity: number
  reply: QuoteReply | null
}

/* ---------- Trang chủ: dữ liệu thật từ các xưởng đã duyệt ---------- */

export interface ShowcaseProduct {
  id: string
  name: string
  price: number
  photoUrl: string
  productType: string | null
  workshopId: string
  workshopName: string
  batchCode: string
}

export interface ShowcaseWorkshop {
  id: string
  name: string
  history: string
  /** Ảnh xưởng đầu tiên, nếu không có thì ảnh sản phẩm mới nhất. */
  photoUrl: string | null
  productTypes: Array<string>
  experience: string
  productCount: number
  hasLocation: boolean
  openingHours: WorkshopOpeningHours | null
}

export interface HomeShowcase {
  products: Array<ShowcaseProduct>
  workshops: Array<ShowcaseWorkshop>
  locations: Array<PublicWorkshopLocation>
  counts: { workshops: number; products: number; batches: number }
  /** Lô cập nhật gần nhất, để dẫn tới trang truy xuất nguồn gốc. */
  latestBatch: {
    code: string
    name: string
    startedAt: string
    finishedAt: string
  } | null
}

/* ---------- Trang riêng của từng hộ ---------- */

/** Thẻ một hộ trong danh bạ `/workshops`. */
export interface WorkshopSummary {
  id: string
  name: string
  artisanName: string | null
  coverUrl: string | null
  productTypes: Array<string>
  experience: string
  address: string | null
  openingHours: WorkshopOpeningHours | null
  productCount: number
  batchCount: number
}

/** Trang riêng của một hộ: câu chuyện, xưởng, sản phẩm và các lô. */
export interface WorkshopPage extends WorkshopSummary {
  history: string
  photoUrls: Array<string>
  certificates: string
  position: [number, number] | null
  products: Array<{
    id: string
    name: string
    price: number
    photoUrl: string
    productType: string | null
    stockStatus: StockStatus
  }>
  batches: Array<{
    code: string
    name: string
    milestones: number
    startedAt: string | null
    finishedAt: string | null
    coverUrl: string | null
    productCount: number
  }>
}
