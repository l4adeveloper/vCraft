/** Kiểm duyệt nội dung: kiểu dữ liệu dùng chung cho máy chủ và trang quản trị. */

export const MAX_MODERATION_NOTE = 500

export interface ModeratedProduct {
  id: string
  name: string
  photoUrl: string
  price: number
  productType: string | null
  workshopId: string
  workshopName: string
  hidden: boolean
  moderationNote: string | null
  resubmitted: boolean
  createdAt: string
}

export interface ModeratedWorkshop {
  id: string
  name: string
  email: string
  products: number
  moderationNote: string | null
  resubmitted: boolean
}

export interface ModerationQueue {
  /** Nội dung bị ẩn mà xưởng đã sửa, chờ xem lại. */
  resubmitted: { products: number; workshops: number }
  products: Array<ModeratedProduct>
  workshops: Array<ModeratedWorkshop>
}
