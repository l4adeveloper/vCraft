import { MAX_MODERATION_NOTE } from '#/lib/moderation'
import { audit } from './account-admin'
import { database, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import { notify } from './notifications'
import type { ModerationQueue } from '#/lib/moderation'

const ISO = (column: string) =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`

/**
 * Danh sách cho tab Kiểm duyệt: nội dung chờ xem lại và đang bị ẩn lên đầu,
 * sau đó là sản phẩm mới đăng. `q` lọc theo tên sản phẩm hoặc tên xưởng.
 */
export async function getModerationQueue(q: string): Promise<ModerationQueue> {
  const db = database()
  const pattern = q ? `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%` : null
  const [products, workshops, counts] = await Promise.all([
    db.query<ModerationQueue['products'][number]>(
      `SELECT p.id, p.name, p.photo_url AS "photoUrl", p.price, p.product_type AS "productType",
              w.id AS "workshopId", w.name AS "workshopName", p.hidden,
              p.moderation_note AS "moderationNote",
              (p.moderation_note IS NOT NULL AND p.moderated_at IS NULL) AS resubmitted,
              ${ISO('p.created_at')} AS "createdAt"
       FROM artisan_products p JOIN artisan_workshops w ON w.id = p.workshop_id
       WHERE $1::text IS NULL OR p.name ILIKE $1 OR w.name ILIKE $1
       ORDER BY (p.moderation_note IS NOT NULL AND p.moderated_at IS NULL) DESC,
                p.moderation_note IS NOT NULL DESC, p.created_at DESC, p.id
       LIMIT 40`,
      [pattern],
    ),
    db.query<ModerationQueue['workshops'][number]>(
      `SELECT w.id, w.name, w.account_email AS email,
              (SELECT COUNT(*)::int FROM artisan_products p WHERE p.workshop_id = w.id) AS products,
              w.moderation_note AS "moderationNote",
              (w.moderation_note IS NOT NULL AND w.moderated_at IS NULL) AS resubmitted
       FROM artisan_workshops w
       WHERE $1::text IS NULL OR w.name ILIKE $1 OR w.account_email ILIKE $1
       ORDER BY (w.moderation_note IS NOT NULL AND w.moderated_at IS NULL) DESC,
                w.moderation_note IS NOT NULL DESC, w.name, w.id
       LIMIT 40`,
      [pattern],
    ),
    db.query<ModerationQueue['resubmitted']>(
      `SELECT
         (SELECT COUNT(*)::int FROM artisan_products
           WHERE moderation_note IS NOT NULL AND moderated_at IS NULL) AS products,
         (SELECT COUNT(*)::int FROM artisan_workshops
           WHERE moderation_note IS NOT NULL AND moderated_at IS NULL) AS workshops`,
    ),
  ])
  return {
    resubmitted: counts.rows[0],
    products: products.rows,
    workshops: workshops.rows,
  }
}

/** Số mục chờ xem lại, cho huy hiệu ở thanh bên. */
export async function countResubmitted() {
  const { rows } = await database().query<{ count: number }>(
    `SELECT ((SELECT COUNT(*) FROM artisan_products WHERE moderation_note IS NOT NULL AND moderated_at IS NULL)
      + (SELECT COUNT(*) FROM artisan_workshops WHERE moderation_note IS NOT NULL AND moderated_at IS NULL))::int AS count`,
  )
  return rows[0].count
}

/**
 * Ẩn (có lý do) hoặc bỏ ẩn một sản phẩm hay một xưởng. Ẩn lại một mục đã được
 * xưởng sửa nghĩa là bản sửa chưa đạt: lý do mới thay lý do cũ.
 */
export async function moderate(actor: string, value: unknown) {
  if (!record(value)) return 400
  const { kind, id, hide } = value
  const note =
    hide === true ? cleanText(value.note, 3, MAX_MODERATION_NOTE) : null
  if (
    (kind !== 'product' && kind !== 'workshop') ||
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    typeof hide !== 'boolean' ||
    (hide && !note)
  )
    return 400

  return withTransaction(async (client) => {
    const table = kind === 'product' ? 'artisan_products' : 'artisan_workshops'
    const { rows } = await client.query<{ name: string; email: string }>(
      kind === 'product'
        ? `UPDATE artisan_products p SET moderation_note = $2,
             moderated_at = CASE WHEN $2::text IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END
           FROM artisan_workshops w WHERE p.id = $1 AND w.id = p.workshop_id
           RETURNING p.name, w.account_email AS email`
        : `UPDATE ${table} SET moderation_note = $2,
             moderated_at = CASE WHEN $2::text IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END
           WHERE id = $1 RETURNING name, account_email AS email`,
      [id, note],
    )
    const target = rows.at(0)
    if (!target) return 404
    const label = kind === 'product' ? 'Sản phẩm' : 'Xưởng'
    await audit(
      client,
      actor,
      `${hide ? 'hide' : 'show'}-${kind}`,
      target.name,
      note ?? '',
    )
    await notify(
      client,
      target.email,
      hide ? 'moderation-hidden' : 'moderation-restored',
      hide
        ? `${label} "${target.name}" đã bị Ban quản lý ẩn`
        : `${label} "${target.name}" đã hiện trở lại`,
      hide ? `Lý do: ${note}. Sửa theo góp ý rồi lưu để gửi xem lại` : '',
      kind === 'product' ? '/artisan?tab=products' : '/artisan?tab=profile',
    )
    return 200
  })
}
