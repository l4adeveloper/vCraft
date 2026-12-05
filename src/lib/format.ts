const priceFormat = new Intl.NumberFormat('vi-VN')

export function formatPrice(value: number): string {
  return `${priceFormat.format(value)} ₫`
}

export function formatNumber(value: number): string {
  return priceFormat.format(value)
}

/** "2026-11-06" → "06/11/2026". Không dùng Date để tránh lệch múi giờ. */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** Thời điểm ISO → "14:05 06/11/2026" theo giờ Việt Nam. */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso))
}

export function daysBetween(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`)
  const end = Date.parse(`${endIso}T00:00:00Z`)
  return Math.round((end - start) / 86_400_000) + 1
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .trim()
    .replace(/\s+/g, ' ')
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
