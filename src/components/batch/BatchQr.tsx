import { useState } from 'react'
import { cx } from '#/lib/format'

interface BatchQrProps {
  code: string
  url: string
  /** SVG do máy chủ sinh bằng thư viện qrcode từ đường dẫn của chính trang. */
  qrSvg: string
  name: string
  /** Hiện nút tải và sao chép (khu làm việc của nghệ nhân). */
  tools?: boolean
  className?: string
}

/** Mã QR của lô: quét để mở trang truy xuất nguồn gốc. */
export function BatchQr({
  code,
  url,
  qrSvg,
  name,
  tools = false,
  className,
}: BatchQrProps) {
  const [copied, setCopied] = useState(false)

  function download() {
    const blob = new Blob([qrSvg], { type: 'image/svg+xml' })
    const href = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = href
    link.download = `vcraft-${code}.svg`
    document.body.append(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(href)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <figure className={cx('batch-qr', className)}>
      <div
        className="batch-qr__image"
        role="img"
        aria-label={`Mã QR truy xuất nguồn gốc lô ${name}, mã ${code}`}
        // SVG được sinh ở máy chủ từ đường dẫn của trang, không chứa dữ liệu người dùng.
        dangerouslySetInnerHTML={{ __html: qrSvg }}
      />
      <figcaption>
        <span className="batch-qr__code">{code}</span>
        <span>Quét để xem hành trình của lô</span>
      </figcaption>
      {tools && (
        <div className="batch-qr__tools">
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={download}
          >
            Tải mã QR (SVG)
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={copy}
          >
            {copied ? 'Đã sao chép' : 'Sao chép đường dẫn'}
          </button>
          <a href={url} target="_blank" rel="noreferrer">
            Mở trang truy xuất
          </a>
        </div>
      )}
    </figure>
  )
}
