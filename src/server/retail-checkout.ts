import { randomUUID } from 'node:crypto'
import { MAX_CART_LINES, cartKey } from '#/lib/cart'
import { MAX_RETAIL_QUANTITY, retailLimit } from '#/lib/retail'
import { database, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import { notify } from './notifications'
import { syncVariantSummary, VARIANTS_JSON } from './product-variants'
import type { CartItem, CartLine, CheckoutReceipt } from '#/lib/cart'
import type { ProductVariant, StockStatus } from '#/lib/artisan'
import type { RetailContact } from '#/lib/retail'
import type { PoolClient } from 'pg'

export function orderCode(id: string) {
  return `DH-${Buffer.from(id.replaceAll('-', ''), 'hex').toString('base64url')}`
}

function readContact(value: unknown): RetailContact | null {
  if (!record(value)) return null
  const name = cleanText(value.name, 2, 120)
  const phone = cleanText(value.phone, 9, 32)
  const address = cleanText(value.address, 5, 300)
  const note = cleanText(value.note ?? '', 0, 500)
  if (
    !name ||
    !phone ||
    !address ||
    note === null ||
    !/^(?:\+84|0)\d{9}$/.test(phone.replace(/[\s.-]/g, ''))
  )
    return null
  return { name, phone, address, note }
}

type CheckoutLine = CartLine & { unitPrice?: number }
function readLines(value: unknown): Array<CheckoutLine> | null {
  if (!Array.isArray(value) || !value.length || value.length > MAX_CART_LINES)
    return null
  const lines: Array<CheckoutLine> = []
  for (const item of value as Array<unknown>) {
    if (
      !record(item) ||
      typeof item.productId !== 'string' ||
      !UUID_V4.test(item.productId) ||
      (item.variantId != null &&
        (typeof item.variantId !== 'string' ||
          !UUID_V4.test(item.variantId))) ||
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_RETAIL_QUANTITY ||
      (item.unitPrice !== undefined &&
        (typeof item.unitPrice !== 'number' ||
          !Number.isSafeInteger(item.unitPrice) ||
          item.unitPrice < 1))
    )
      return null
    const line = {
      productId: item.productId.toLowerCase(),
      variantId:
        typeof item.variantId === 'string'
          ? item.variantId.toLowerCase()
          : null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    }
    if (lines.some((existing) => cartKey(existing) === cartKey(line)))
      return null
    lines.push(line)
  }
  return lines
}

interface SaleProduct {
  id: string
  name: string
  photoUrl: string
  price: number
  stockStatus: StockStatus
  stockQuantity: number | null
  workshopId: string
  workshopName: string
  owner: string
  variants: Array<ProductVariant>
}

async function resolveLines(
  client: Pick<PoolClient, 'query'>,
  lines: Array<CartLine>,
  lock = false,
) {
  const productIds = [...new Set(lines.map((line) => line.productId))]
  // A separate statement after waiting on the parent locks gets a fresh snapshot
  // of child variant rows. A JSON subquery in the locking SELECT can be stale.
  if (lock)
    await client.query(
      'SELECT id FROM artisan_products WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [productIds],
    )
  const { rows } = await client.query<SaleProduct>(
    `SELECT p.id,p.name,p.photo_url AS "photoUrl",p.price,
    p.stock_status AS "stockStatus",p.stock_quantity AS "stockQuantity", w.id AS "workshopId",
    w.name AS "workshopName",w.account_email AS owner, ${VARIANTS_JSON('p')} AS variants
    FROM artisan_products p JOIN artisan_workshops w ON w.id=p.workshop_id
    JOIN accounts a ON a.email=w.account_email AND a.artisan_status='approved' AND a.disabled_at IS NULL
    WHERE p.id=ANY($1::uuid[]) AND NOT p.hidden AND p.moderation_note IS NULL AND w.moderation_note IS NULL
    ORDER BY p.id`,
    [productIds],
  )
  return lines.map((line) => {
    const product = rows.find((p) => p.id === line.productId)
    const variant = product?.variants.find((v) => v.id === line.variantId)
    const selection = line.variantId
      ? variant
      : product?.variants.length
        ? undefined
        : product
    const available = !!selection
    const item: CartItem = {
      ...line,
      name: product?.name ?? 'Sản phẩm không còn được bán',
      variantName: variant?.name ?? null,
      photoUrl: product?.photoUrl ?? '',
      workshopName: product?.workshopName ?? '',
      workshopId: product?.workshopId ?? '',
      unitPrice: selection?.price ?? 0,
      limit: selection ? retailLimit(selection) : 0,
      stockQuantity: selection?.stockQuantity ?? null,
      madeToOrder: selection?.stockStatus === 'made-to-order',
      available,
      reason: !product
        ? 'Sản phẩm không còn được bán'
        : !selection
          ? 'Lựa chọn này đã thay đổi. Hãy chọn lại trên trang sản phẩm'
          : null,
    }
    return { item, product, selection }
  })
}

export async function previewCart(value: unknown) {
  if (Array.isArray(value) && !value.length)
    return { status: 200, body: { items: [] } }
  const lines = readLines(value)
  if (!lines) return { status: 400, body: {} }
  const resolved = await resolveLines(database(), lines)
  return { status: 200, body: { items: resolved.map((line) => line.item) } }
}

async function receipt(
  client: Pick<PoolClient, 'query'>,
  id: string,
): Promise<CheckoutReceipt> {
  const { rows } = await client.query<CheckoutReceipt['orders'][number]>(
    `SELECT o.id,o.product_name AS "productName",
    o.variant_name AS "variantName",w.name AS "workshopName",o.quantity,(o.unit_price::bigint*o.quantity)::float8 AS total
    FROM retail_orders o JOIN artisan_workshops w ON w.id=o.workshop_id WHERE o.checkout_id=$1 ORDER BY o.id`,
    [id],
  )
  return {
    id,
    code: `GH-${id.slice(0, 8).toUpperCase()}`,
    orders: rows.map((row) => ({ ...row, code: orderCode(row.id) })),
    total: rows.reduce((sum, row) => sum + row.total, 0),
  }
}

/** Validate every line under product locks before creating or reserving anything. */
export async function placeCheckout(
  buyer: string,
  value: unknown,
  single = false,
) {
  if (!record(value) || typeof value.id !== 'string' || !UUID_V4.test(value.id))
    return { status: 400 }
  const id = value.id.toLowerCase()
  const lines = readLines(value.items)
  const contact = readContact(value.contact)
  if (
    !lines ||
    !contact ||
    (single && lines.length !== 1) ||
    (!single && lines.some((line) => line.unitPrice === undefined))
  )
    return { status: 400 }
  return withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `vcraft-retail-order:${id}`,
    ])
    if (single) {
      const old = await client.query<{ buyer_email: string | null }>(
        'SELECT buyer_email FROM retail_orders WHERE id=$1',
        [id],
      )
      if (old.rows.length)
        return {
          status: old.rows[0].buyer_email === buyer ? 200 : 409,
          body: { code: orderCode(id) },
        }
    }
    const existing = await client.query<{ buyer_email: string | null }>(
      'SELECT buyer_email FROM retail_checkouts WHERE id=$1',
      [id],
    )
    if (existing.rows.length)
      return existing.rows[0].buyer_email === buyer
        ? { status: 200, body: await receipt(client, id) }
        : { status: 409 }
    const resolved = await resolveLines(client, lines, true)
    for (const [index, { item }] of resolved.entries()) {
      const issue = !item.available
        ? 'unavailable'
        : item.quantity > item.limit
          ? 'stock'
          : lines[index].unitPrice !== undefined &&
              lines[index].unitPrice !== item.unitPrice
            ? 'price'
            : null
      if (issue)
        return {
          status: 409,
          body: {
            issue,
            productId: item.productId,
            variantId: item.variantId,
            limit: item.limit,
            unitPrice: item.unitPrice,
          },
        }
    }
    await client.query(
      'INSERT INTO retail_checkouts(id,buyer_email) VALUES ($1,$2)',
      [id, buyer],
    )
    for (const { item, product, selection } of resolved) {
      if (!product || !selection)
        throw new Error('Validated checkout lost its selection')
      const tracked =
        selection.stockStatus === 'in-stock' && selection.stockQuantity !== null
      if (tracked) {
        if (item.variantId)
          await client.query(
            'UPDATE artisan_product_variants SET stock_quantity=stock_quantity-$2 WHERE id=$1',
            [item.variantId, item.quantity],
          )
        else
          await client.query(
            'UPDATE artisan_products SET stock_quantity=stock_quantity-$2, stock_version=stock_version+1 WHERE id=$1',
            [item.productId, item.quantity],
          )
      }
      const orderId = single ? id : randomUUID()
      await client.query(
        `INSERT INTO retail_orders(id,buyer_email,workshop_id,product_id,product_name,photo_url,unit_price,quantity,reserved,contact,checkout_id,variant_id,variant_name)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          orderId,
          buyer,
          product.workshopId,
          item.productId,
          item.name,
          item.photoUrl,
          item.unitPrice,
          item.quantity,
          tracked ? item.quantity : 0,
          contact,
          id,
          item.variantId,
          item.variantName,
        ],
      )
      await notify(
        client,
        product.owner,
        'retail-order',
        `Đơn mua lẻ mới: ${item.quantity} × ${item.name}${item.variantName ? ` · ${item.variantName}` : ''}`,
        `Giao đến ${contact.address}. Xác nhận ngày giao để khách yên tâm`,
        '/artisan?tab=orders',
      )
    }
    for (const productId of new Set(lines.map((line) => line.productId)))
      await syncVariantSummary(client, productId)
    const result = await receipt(client, id)
    return {
      status: 201,
      body: single ? { ...result, code: orderCode(id) } : result,
    }
  })
}
