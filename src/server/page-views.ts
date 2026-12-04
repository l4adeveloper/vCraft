import { normalizeBatchCode } from '#/lib/artisan'
import { isoDate } from '#/lib/quote'
import { database } from './db'
import { record, UUID_V4 } from './http'

/**
 * Cộng một lượt xem trang sản phẩm hoặc trang lô (gộp theo ngày, giờ Việt Nam).
 * Lượt mở trang lô từ mã QR được tính thêm vào cột lượt quét.
 */
export async function recordPageView(value: unknown) {
  if (!record(value)) return 400
  const { kind, id, qr } = value
  if (kind === 'product') {
    if (typeof id !== 'string' || !UUID_V4.test(id)) return 400
    const result = await database().query(
      `INSERT INTO page_views (kind, target_id, day, views)
       SELECT 'product', id, $2::date, 1 FROM artisan_products WHERE id = $1
       ON CONFLICT (kind, target_id, day) DO UPDATE SET views = page_views.views + 1`,
      [id, isoDate(0)],
    )
    return result.rowCount ? 204 : 404
  }
  if (kind === 'batch') {
    const code = normalizeBatchCode(id)
    if (!code) return 400
    const scan = qr === true ? 1 : 0
    const result = await database().query(
      `INSERT INTO page_views (kind, target_id, day, views, scans)
       SELECT 'batch', id, $2::date, 1, $3 FROM production_batches WHERE code = $1
       ON CONFLICT (kind, target_id, day) DO UPDATE
         SET views = page_views.views + 1, scans = page_views.scans + EXCLUDED.scans`,
      [code, isoDate(0), scan],
    )
    return result.rowCount ? 204 : 404
  }
  return 400
}
