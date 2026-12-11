/**
 * Quy tắc "được hiện công khai" viết bằng TypeScript, dùng cho kho dữ liệu trong
 * bộ nhớ. Bản SQL tương ứng nằm ở `src/server/public-sql.ts`; bộ kiểm thử kho dữ
 * liệu chạy cùng dữ liệu trên cả hai bản để chắc hai nơi luôn khớp nhau.
 */
export interface OwnerState {
  artisanStatus: 'pending' | 'approved' | 'rejected' | null
  disabled: boolean
}

/** Xưởng hiện công khai: chủ đã được duyệt, không bị khóa, xưởng không bị ẩn. */
export function isPublicWorkshop(
  owner: OwnerState | undefined,
  workshop: { moderationNote: string | null },
) {
  return (
    owner?.artisanStatus === 'approved' &&
    !owner.disabled &&
    workshop.moderationNote === null
  )
}

/** Sản phẩm hiện công khai: xưởng không tạm ẩn và Ban quản lý không ẩn. */
export function isVisibleProduct(product: {
  hidden: boolean
  moderationNote: string | null
}) {
  return !product.hidden && product.moderationNote === null
}
