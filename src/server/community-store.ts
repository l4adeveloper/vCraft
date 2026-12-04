import { NOTICE_AUDIENCES, NOTICE_CATEGORIES } from '#/lib/community'
import { getCatalog } from './catalog'
import { database, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import { notifyMany } from './notifications'
import type { CommunityNotice } from '#/lib/community'

type NoticeRow = Omit<CommunityNotice, 'publishedAt'> & {
  published_at: Date | null
}

const FIELDS = `id, title, category, body, published_at, version, audience,
  audience_types AS "audienceTypes"`

function toNotice({ published_at, ...notice }: NoticeRow): CommunityNotice {
  return { ...notice, publishedAt: published_at?.toISOString() ?? null }
}

/** `publicOnly`: chỉ tin đã đăng cho mọi người (trang tin công khai). */
export async function getNotices(publicOnly: boolean) {
  const { rows } = await database().query<NoticeRow>(
    publicOnly
      ? `SELECT ${FIELDS} FROM community_notices
         WHERE published_at IS NOT NULL AND audience = 'public'
         ORDER BY published_at DESC, id`
      : `SELECT ${FIELDS} FROM community_notices ORDER BY updated_at DESC, id`,
  )
  return rows.map(toNotice)
}

export function getAdminNotices() {
  return getNotices(false)
}

/**
 * Tin hiện trong khu làm việc của một hộ: tin chung và tin gửi riêng cho mọi
 * hộ hoặc cho hộ nhận làm loại sản phẩm trùng với hồ sơ xưởng.
 */
export async function getArtisanNotices(email: string) {
  const { rows } = await database().query<NoticeRow>(
    `SELECT ${FIELDS} FROM community_notices n
     WHERE n.published_at IS NOT NULL AND (
       n.audience = 'public' OR cardinality(n.audience_types) = 0 OR EXISTS (
         SELECT 1 FROM artisan_workshops w
         WHERE w.account_email = $1 AND w.product_types && n.audience_types
       ))
     ORDER BY n.published_at DESC, n.id LIMIT 5`,
    [email],
  )
  return rows.map(toNotice)
}

export async function saveNotice(value: unknown) {
  if (!record(value)) return 400
  const { id, category, published, version, audience } = value
  const title = cleanText(value.title, 2, 160)
  const body = cleanText(value.body, 1, 3000)
  const catalog = await getCatalog()
  const audienceTypes = Array.isArray(value.audienceTypes)
    ? (value.audienceTypes as Array<unknown>)
    : []
  if (
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    typeof category !== 'string' ||
    !Object.hasOwn(NOTICE_CATEGORIES, category) ||
    typeof published !== 'boolean' ||
    typeof audience !== 'string' ||
    !Object.hasOwn(NOTICE_AUDIENCES, audience) ||
    audienceTypes.some(
      (type) =>
        typeof type !== 'string' || !catalog.productTypes.includes(type),
    ) ||
    (version !== null &&
      (typeof version !== 'number' ||
        !Number.isSafeInteger(version) ||
        version < 0 ||
        version >= 2_147_483_647)) ||
    !title ||
    !body
  )
    return 400
  // Tin công khai gửi cho mọi người, không lọc theo loại sản phẩm.
  const types = audience === 'artisans' ? [...new Set(audienceTypes)] : []

  return withTransaction(async (client) => {
    const before = await client.query<{ published: boolean }>(
      'SELECT published_at IS NOT NULL AS published FROM community_notices WHERE id = $1',
      [id],
    )
    const wasPublished = before.rows.at(0)?.published ?? false
    const fields = [id, title, category, body, published, audience, types]
    const result =
      version === null
        ? await client.query(
            `INSERT INTO community_notices (id, title, category, body, published_at, audience, audience_types)
             VALUES ($1, $2, $3, $4, CASE WHEN $5 THEN CURRENT_TIMESTAMP END, $6, $7)
             ON CONFLICT (id) DO NOTHING`,
            fields,
          )
        : await client.query(
            `UPDATE community_notices SET title = $2, category = $3, body = $4,
               published_at = CASE WHEN $5 THEN COALESCE(published_at, CURRENT_TIMESTAMP) END,
               audience = $6, audience_types = $7,
               updated_at = CURRENT_TIMESTAMP, version = version + 1
             WHERE id = $1 AND version = $8`,
            [...fields, version],
          )
    if (!result.rowCount) return 409
    // Lần đầu đăng tin gửi riêng: báo cho các hộ nhận được tin.
    if (published && !wasPublished && audience === 'artisans') {
      const { rows } = await client.query<{ email: string }>(
        `SELECT a.email FROM accounts a
         LEFT JOIN artisan_workshops w ON w.account_email = a.email
         WHERE a.role = 'artisan' AND a.artisan_status = 'approved' AND a.disabled_at IS NULL
           AND (cardinality($1::text[]) = 0 OR w.product_types && $1::text[])`,
        [types],
      )
      await notifyMany(
        client,
        rows.map((row) => row.email),
        'notice',
        `Tin từ Ban quản lý: ${title}`,
        body.slice(0, 160),
        '/artisan',
      )
    }
    return 200
  })
}
