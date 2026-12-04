import { parseHttpsImageUrl } from './artisan'

/**
 * Ảnh tải lên được lưu thành hai bản WebP:
 *   /images/<id>/large.webp  tối đa 1600px, dùng ở trang chi tiết
 *   /images/<id>/thumb.webp  tối đa 480px, dùng ở danh sách và ảnh xem trước
 * Dữ liệu (ảnh xưởng, ảnh sản phẩm, ảnh minh chứng) lưu đường dẫn bản lớn.
 */
export const IMAGE_VARIANTS = { large: 1600, thumb: 480 } as const
export type ImageVariant = keyof typeof IMAGE_VARIANTS

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]

const UPLOADED_IMAGE =
  /^\/images\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/large\.webp$/

export function uploadedImageUrl(id: string, variant: ImageVariant = 'large') {
  return `/images/${id}/${variant}.webp`
}

/** Ảnh hợp lệ: ảnh đã tải lên vCraft hoặc đường dẫn HTTPS bên ngoài. */
export function parseImageUrl(value: unknown) {
  if (typeof value === 'string' && UPLOADED_IMAGE.test(value.trim())) {
    return value.trim()
  }
  return parseHttpsImageUrl(value)
}

export function isUploadedImage(url: string) {
  return UPLOADED_IMAGE.test(url)
}

/** Bản thu nhỏ của ảnh đã tải lên; đường dẫn ngoài giữ nguyên. */
export function thumbUrl(url: string) {
  const match = UPLOADED_IMAGE.exec(url)
  return match ? uploadedImageUrl(match[1], 'thumb') : url
}

/** srcset cho ảnh đã tải lên để trình duyệt tự chọn bản vừa khung. */
export function imageSrcSet(url: string) {
  const match = UPLOADED_IMAGE.exec(url)
  if (!match) return undefined
  return `${uploadedImageUrl(match[1], 'thumb')} ${IMAGE_VARIANTS.thumb}w, ${url} ${IMAGE_VARIANTS.large}w`
}
