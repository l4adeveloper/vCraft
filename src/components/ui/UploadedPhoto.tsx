import { imageSrcSet, thumbUrl } from '#/lib/images'
import { cx } from '#/lib/format'

interface UploadedPhotoProps {
  /** Ảnh xưởng tải lên vCraft hoặc đường dẫn HTTPS do xưởng cung cấp. */
  url: string
  alt: string
  /** Độ rộng hiển thị, để trình duyệt chọn bản thu nhỏ hay bản lớn. */
  sizes: string
  className?: string
}

/** Ảnh do xưởng cung cấp: dùng bản thu nhỏ khi khung nhỏ, không gửi Referer ra ngoài. */
export function UploadedPhoto({
  url,
  alt,
  sizes,
  className,
}: UploadedPhotoProps) {
  return (
    <img
      className={cx('photo', className)}
      src={thumbUrl(url)}
      srcSet={imageSrcSet(url)}
      sizes={sizes}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
    />
  )
}
