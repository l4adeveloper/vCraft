import {
  MAX_PRODUCT_VARIANTS,
  MAX_STOCK_QUANTITY,
  MAX_UNIT_PRICE,
  STOCK_STATUSES,
} from '#/lib/artisan'
import { cleanText, record, UUID_V4 } from './http'
import type { ProductVariant } from '#/lib/artisan'
import type { PoolClient } from 'pg'

export const VARIANTS_JSON = (product: string) => `COALESCE((
  SELECT jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price', v.price,
    'stockStatus', v.stock_status, 'stockQuantity', v.stock_quantity) ORDER BY v.position, v.id)
  FROM artisan_product_variants v WHERE v.product_id = ${product}.id AND v.active
), '[]'::jsonb)`

export function readVariants(value: unknown): Array<ProductVariant> | null {
  if (!Array.isArray(value) || value.length > MAX_PRODUCT_VARIANTS) return null
  const variants: Array<ProductVariant> = []
  for (const row of value as Array<unknown>) {
    if (!record(row)) return null
    const name = cleanText(row.name, 1, 100)
    if (
      !name ||
      typeof row.id !== 'string' ||
      !UUID_V4.test(row.id) ||
      variants.some(
        (v) =>
          v.id === String(row.id).toLowerCase() ||
          v.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'),
      ) ||
      typeof row.price !== 'number' ||
      !Number.isInteger(row.price) ||
      row.price < 1 ||
      row.price > MAX_UNIT_PRICE ||
      typeof row.stockStatus !== 'string' ||
      !Object.hasOwn(STOCK_STATUSES, row.stockStatus) ||
      (row.stockStatus === 'in-stock' &&
        (typeof row.stockQuantity !== 'number' ||
          !Number.isInteger(row.stockQuantity) ||
          row.stockQuantity < 0 ||
          row.stockQuantity > MAX_STOCK_QUANTITY))
    )
      return null
    variants.push({
      id: row.id.toLowerCase(),
      name,
      price: row.price,
      stockStatus: row.stockStatus as ProductVariant['stockStatus'],
      stockQuantity:
        row.stockStatus === 'made-to-order'
          ? null
          : row.stockStatus === 'out-of-stock'
            ? 0
            : (row.stockQuantity as number),
    })
  }
  return variants
}

/** Parent fields summarize the active choices for existing catalog consumers. Parent is locked first. */
export async function syncVariantSummary(
  client: Pick<PoolClient, 'query'>,
  productId: string,
) {
  await client.query(
    `UPDATE artisan_products p SET price = s.price, stock_version = p.stock_version + 1,
    stock_status = CASE WHEN s.ready THEN 'in-stock' WHEN s.made THEN 'made-to-order' ELSE 'out-of-stock' END,
    stock_quantity = CASE WHEN NOT s.ready AND s.made THEN NULL ELSE s.quantity END
    FROM (SELECT MIN(price) AS price, bool_or(stock_status = 'in-stock' AND stock_quantity > 0) AS ready,
      bool_or(stock_status = 'made-to-order') AS made,
      COALESCE(SUM(stock_quantity) FILTER (WHERE stock_status = 'in-stock'), 0)::int AS quantity
      FROM artisan_product_variants WHERE product_id=$1 AND active HAVING COUNT(*) > 0) s
    WHERE p.id=$1`,
    [productId],
  )
}
