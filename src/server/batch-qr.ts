import { getRequestUrl } from '@tanstack/react-start/server'
import QRCode from 'qrcode'

/** Gốc tuyệt đối của trang: cấu hình VCRAFT_ORIGIN khi chạy sau proxy, nếu không thì lấy từ yêu cầu. */
function siteOrigin() {
  const configured = process.env.VCRAFT_ORIGIN?.trim()
  try {
    return new URL(configured || getRequestUrl()).origin
  } catch {
    return 'http://localhost:3000'
  }
}

export function batchUrl(code: string) {
  return `${siteOrigin()}/batches/${code}`
}

/** Mã QR dạng SVG trỏ tới trang công khai của lô. */
export function batchQrSvg(url: string) {
  return QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    color: { dark: '#302922', light: '#ffffff' },
  })
}

/** Mã QR mang thêm `?qr=1` để đếm lượt quét; đường dẫn hiển thị và sao chép thì không. */
export async function withQr<T extends { code: string }>(batch: T) {
  const url = batchUrl(batch.code)
  return { ...batch, url, qrSvg: await batchQrSvg(`${url}?qr=1`) }
}
