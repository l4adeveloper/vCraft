import { parseImageUrl } from '#/lib/images'
import { isoDate, isValidDate } from '#/lib/quote'
import { MAX_PROGRESS_PHOTOS } from '#/lib/quotation'
import { retailLimit } from '#/lib/retail'
import { database, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import { notify } from './notifications'
import type { StockStatus } from '#/lib/artisan'
import type { RetailContact, RetailOrder, RetailStatus } from '#/lib/retail'
import type { PoolClient } from 'pg'

type Client = Pick<PoolClient, 'query'>

/** Mã đơn lẻ hiển thị cho khách và xưởng, ví dụ "DH-4kQ…". */
export function orderCode(id: string) {
  return `DH-${Buffer.from(id.replaceAll('-', ''), 'hex').toString('base64url')}`
}

const PROGRESS = `COALESCE((
  SELECT jsonb_agg(jsonb_build_object(
    'id', p.id, 'stage', p.stage, 'note', p.note, 'photoUrls', p.photo_urls, 'percent', p.percent,
    'createdAt', to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  ) ORDER BY p.created_at)
  FROM quote_progress p WHERE p.retail_order_id = o.id
), '[]'::jsonb)`

const FIELDS = `o.id, o.product_id AS "productId", o.product_name AS "productName",
  o.photo_url AS "photoUrl", o.unit_price AS "unitPrice", o.quantity, o.status,
  to_char(o.completion_date, 'YYYY-MM-DD') AS "completionDate",
  o.decline_reason AS "declineReason",
  to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt",
  o.contact, w.name AS "workshopName", ${PROGRESS} AS progress`

function withCode(rows: Array<Omit<RetailOrder, 'code'>>): Array<RetailOrder> {
  return rows.map((row) => ({ ...row, code: orderCode(row.id) }))
}

export async function getBuyerRetailOrders(email: string) {
  const { rows } = await database().query<Omit<RetailOrder, 'code'>>(
    `SELECT ${FIELDS} FROM retail_orders o JOIN artisan_workshops w ON w.id = o.workshop_id
     WHERE o.buyer_email = $1 ORDER BY o.created_at DESC, o.id DESC`,
    [email],
  )
  return withCode(rows)
}

export async function getArtisanRetailOrders(email: string) {
  const { rows } = await database().query<Omit<RetailOrder, 'code'>>(
    `SELECT ${FIELDS} FROM retail_orders o JOIN artisan_workshops w ON w.id = o.workshop_id
     WHERE w.account_email = $1
     ORDER BY CASE o.status WHEN 'placed' THEN 0 WHEN 'confirmed' THEN 1
       WHEN 'in-production' THEN 2 ELSE 3 END, o.created_at DESC, o.id DESC`,
    [email],
  )
  return withCode(rows)
}

function readContact(value: unknown): RetailContact | null {
  if (!record(value)) return null
  const name = cleanText(value.name, 2, 120)
  const phone = cleanText(value.phone, 9, 32)
  const address = cleanText(value.address, 5, 300)
  const note = cleanText(value.note ?? '', 0, 500)
  if (!name || !phone || !address || note === null) return null
  if (!/^(?:\+84|0)\d{9}$/.test(phone.replace(/[\s.-]/g, ''))) return null
  return { name, phone, address, note }
}

/** Trả số hàng đã giữ cho sản phẩm khi đơn bị hủy hoặc bị từ chối. */
async function releaseStock(client: Client, id: string) {
  await client.query(
    `UPDATE artisan_products p SET stock_quantity = p.stock_quantity + o.reserved
     FROM retail_orders o
     WHERE o.id = $1 AND p.id = o.product_id AND o.reserved > 0 AND p.stock_quantity IS NOT NULL`,
    [id],
  )
  await client.query('UPDATE retail_orders SET reserved = 0 WHERE id = $1', [
    id,
  ])
}

/**
 * Khách đặt mua lẻ một sản phẩm ở giá niêm yết. Hàng có khai số lượng thì
 * giữ ngay phần khách đặt. Gửi lại cùng mã đơn (bấm hai lần) không tạo đơn mới.
 */
export async function placeRetailOrder(buyer: string, value: unknown) {
  if (!record(value)) return { status: 400 }
  const { id, productId, quantity } = value
  const contact = readContact(value.contact)
  if (
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    typeof productId !== 'string' ||
    !UUID_V4.test(productId) ||
    typeof quantity !== 'number' ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    !contact
  )
    return { status: 400 }

  return withTransaction(async (client) => {
    const existing = await client.query<{ buyer_email: string | null }>(
      'SELECT buyer_email FROM retail_orders WHERE id = $1',
      [id],
    )
    if (existing.rows.length)
      return {
        status: existing.rows[0].buyer_email === buyer ? 200 : 409,
        body: { code: orderCode(id) },
      }

    const { rows } = await client.query<{
      workshop_id: string
      name: string
      photo_url: string
      price: number
      stock_status: StockStatus
      stock_quantity: number | null
      owner: string
    }>(
      `SELECT p.workshop_id, p.name, p.photo_url, p.price, p.stock_status, p.stock_quantity,
              w.account_email AS owner
       FROM artisan_products p JOIN artisan_workshops w ON w.id = p.workshop_id
       JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
         AND a.disabled_at IS NULL AND w.moderation_note IS NULL
       WHERE p.id = $1 AND NOT p.hidden AND p.moderation_note IS NULL
       FOR UPDATE OF p`,
      [productId],
    )
    const product = rows.at(0)
    if (!product) return { status: 404 }
    const limit = retailLimit({
      stockStatus: product.stock_status,
      stockQuantity: product.stock_quantity,
    })
    if (quantity > limit) return { status: 409, body: { limit } }

    const tracked =
      product.stock_status === 'in-stock' && product.stock_quantity !== null
    if (tracked)
      await client.query(
        'UPDATE artisan_products SET stock_quantity = stock_quantity - $2 WHERE id = $1',
        [productId, quantity],
      )
    await client.query(
      `INSERT INTO retail_orders (id, buyer_email, workshop_id, product_id, product_name, photo_url,
         unit_price, quantity, reserved, contact)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        buyer,
        product.workshop_id,
        productId,
        product.name,
        product.photo_url,
        product.price,
        quantity,
        tracked ? quantity : 0,
        contact,
      ],
    )
    await notify(
      client,
      product.owner,
      'retail-order',
      `Đơn mua lẻ mới: ${quantity} × ${product.name}`,
      `Giao đến ${contact.address}. Xác nhận ngày giao để khách yên tâm`,
      '/artisan?tab=orders',
    )
    return { status: 201, body: { code: orderCode(id) } }
  })
}

/** Khách hủy đơn khi xưởng chưa xác nhận. */
export async function cancelRetailOrder(buyer: string, id: unknown) {
  if (typeof id !== 'string' || !UUID_V4.test(id)) return 400
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ owner: string; name: string }>(
      `UPDATE retail_orders o SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
       FROM artisan_workshops w
       WHERE o.id = $1 AND o.buyer_email = $2 AND o.status = 'placed' AND w.id = o.workshop_id
       RETURNING w.account_email AS owner, o.product_name AS name`,
      [id, buyer],
    )
    const order = rows.at(0)
    if (!order) return 409
    await releaseStock(client, id)
    await notify(
      client,
      order.owner,
      'retail-cancelled',
      `Khách đã hủy đơn mua lẻ: ${order.name}`,
      '',
      '/artisan?tab=orders',
    )
    return 200
  })
}

const NEXT: Record<
  'confirm' | 'decline' | 'start' | 'deliver',
  { from: Array<RetailStatus>; to: RetailStatus; title: string }
> = {
  confirm: {
    from: ['placed'],
    to: 'confirmed',
    title: 'Xưởng đã xác nhận đơn mua lẻ',
  },
  decline: {
    from: ['placed'],
    to: 'declined',
    title: 'Xưởng chưa nhận được đơn mua lẻ',
  },
  start: {
    from: ['confirmed'],
    to: 'in-production',
    title: 'Xưởng đang chuẩn bị đơn mua lẻ',
  },
  deliver: {
    from: ['confirmed', 'in-production'],
    to: 'delivered',
    title: 'Xưởng đã giao đơn mua lẻ',
  },
}

/** Xưởng xác nhận, từ chối, cập nhật tiến độ hoặc giao một đơn lẻ của mình. */
export async function actOnRetailOrder(artisan: string, value: unknown) {
  if (!record(value)) return 400
  const { id, action } = value
  if (typeof id !== 'string' || !UUID_V4.test(id)) return 400

  if (action === 'progress') return saveRetailProgress(artisan, id, value)
  if (
    action !== 'confirm' &&
    action !== 'decline' &&
    action !== 'start' &&
    action !== 'deliver'
  )
    return 400
  const { completionDate } = value
  const reason = action === 'decline' ? cleanText(value.reason, 3, 300) : null
  if (
    action === 'confirm' &&
    (typeof completionDate !== 'string' ||
      !isValidDate(completionDate) ||
      completionDate < isoDate(0))
  )
    return 400
  if (action === 'decline' && !reason) return 400
  const step = NEXT[action]

  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      status: RetailStatus
      buyer: string | null
      name: string
    }>(
      `SELECT o.status, o.buyer_email AS buyer, o.product_name AS name
       FROM retail_orders o JOIN artisan_workshops w ON w.id = o.workshop_id
       WHERE o.id = $1 AND w.account_email = $2 FOR UPDATE OF o`,
      [id, artisan],
    )
    const order = rows.at(0)
    if (!order) return 404
    if (order.status === step.to) return 200
    if (!step.from.includes(order.status)) return 409
    await client.query(
      `UPDATE retail_orders SET status = $2, updated_at = CURRENT_TIMESTAMP,
         completion_date = COALESCE($3::date, completion_date),
         decline_reason = COALESCE($4, decline_reason)
       WHERE id = $1`,
      [id, step.to, action === 'confirm' ? completionDate : null, reason],
    )
    if (action === 'decline') await releaseStock(client, id)
    if (order.buyer)
      await notify(
        client,
        order.buyer,
        `retail-${step.to}`,
        `${step.title}: ${order.name}`,
        action === 'confirm'
          ? `Dự kiến giao ngày ${String(completionDate).split('-').reverse().join('/')}`
          : action === 'decline'
            ? `Lý do: ${reason}`
            : '',
        '/account',
      )
    return 200
  })
}

async function saveRetailProgress(
  artisan: string,
  id: string,
  input: Record<string, unknown>,
) {
  const stage = cleanText(input.stage, 1, 80)
  const note = cleanText(input.note ?? '', 0, 600)
  const { percent, photoUrls } = input
  if (
    !stage ||
    note === null ||
    (percent != null &&
      (typeof percent !== 'number' ||
        !Number.isInteger(percent) ||
        percent < 0 ||
        percent > 100)) ||
    !Array.isArray(photoUrls) ||
    photoUrls.length > MAX_PROGRESS_PHOTOS
  )
    return 400
  const photos = (photoUrls as Array<unknown>).map(parseImageUrl)
  if (photos.some((url) => url === null)) return 400

  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      status: RetailStatus
      buyer: string | null
      name: string
    }>(
      `SELECT o.status, o.buyer_email AS buyer, o.product_name AS name
       FROM retail_orders o JOIN artisan_workshops w ON w.id = o.workshop_id
       WHERE o.id = $1 AND w.account_email = $2 FOR UPDATE OF o`,
      [id, artisan],
    )
    const order = rows.at(0)
    if (!order) return 404
    if (order.status !== 'confirmed' && order.status !== 'in-production')
      return 409
    await client.query(
      `INSERT INTO quote_progress (id, retail_order_id, stage, note, photo_urls, percent)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [crypto.randomUUID(), id, stage, note, photos, percent ?? null],
    )
    if (order.status === 'confirmed')
      await client.query(
        `UPDATE retail_orders SET status = 'in-production', updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [id],
      )
    if (order.buyer)
      await notify(
        client,
        order.buyer,
        'retail-progress',
        `Đơn ${order.name} vừa cập nhật tiến độ (${stage}${percent != null ? `, ${percent}%` : ''})`,
        note,
        '/account',
      )
    return 200
  })
}
