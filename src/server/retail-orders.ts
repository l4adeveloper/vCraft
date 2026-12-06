import { parseImageUrl } from '#/lib/images'
import { isoDate, isValidDate } from '#/lib/quote'
import { MAX_PROGRESS_PHOTOS } from '#/lib/quotation'
import { database, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import { notify } from './notifications'
import { orderCode, placeCheckout } from './retail-checkout'
import { syncVariantSummary } from './product-variants'
import type { RetailOrder, RetailStatus } from '#/lib/retail'
import type { PoolClient } from 'pg'

export { orderCode } from './retail-checkout'

type Client = Pick<PoolClient, 'query'>

const PROGRESS = `COALESCE((
  SELECT jsonb_agg(jsonb_build_object(
    'id', p.id, 'stage', p.stage, 'note', p.note, 'photoUrls', p.photo_urls, 'percent', p.percent,
    'createdAt', to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  ) ORDER BY p.created_at)
  FROM quote_progress p WHERE p.retail_order_id = o.id
), '[]'::jsonb)`

const FIELDS = `o.id, o.product_id AS "productId", o.product_name AS "productName",
  o.variant_name AS "variantName", o.checkout_id AS "checkoutId", o.photo_url AS "photoUrl", o.unit_price AS "unitPrice", o.quantity, o.status,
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

/** Trả đúng kho của lựa chọn đã đặt; không tự chuyển hàng về phiên bản khác. */
async function releaseStock(client: Client, id: string) {
  const { rows } = await client.query<{
    product_id: string | null
    variant_id: string | null
    reserved: number
  }>('SELECT product_id,variant_id,reserved FROM retail_orders WHERE id=$1', [
    id,
  ])
  const order = rows[0]
  if (order.reserved > 0 && order.product_id) {
    await client.query(
      'SELECT id FROM artisan_products WHERE id=$1 FOR UPDATE',
      [order.product_id],
    )
    if (order.variant_id) {
      await client.query(
        'UPDATE artisan_product_variants SET stock_quantity=stock_quantity+$2 WHERE id=$1 AND stock_quantity IS NOT NULL',
        [order.variant_id, order.reserved],
      )
      await syncVariantSummary(client, order.product_id)
    } else
      await client.query(
        'UPDATE artisan_products SET stock_quantity=stock_quantity+$2, stock_version=stock_version+1 WHERE id=$1 AND stock_quantity IS NOT NULL',
        [order.product_id, order.reserved],
      )
  }
  await client.query('UPDATE retail_orders SET reserved=0 WHERE id=$1', [id])
}

/** Mua ngay dùng cùng giao dịch kiểm tra giá và giữ hàng với giỏ hàng. */
export async function placeRetailOrder(buyer: string, value: unknown) {
  if (!record(value)) return { status: 400 }
  return placeCheckout(
    buyer,
    {
      id: value.id,
      contact: value.contact,
      items: [
        {
          productId: value.productId,
          variantId: value.variantId,
          quantity: value.quantity,
          unitPrice: value.unitPrice,
        },
      ],
    },
    true,
  )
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
         decline_reason = COALESCE($4, decline_reason),
         delivered_at = CASE WHEN $2 = 'delivered'
           THEN COALESCE(delivered_at, CURRENT_TIMESTAMP) ELSE delivered_at END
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
