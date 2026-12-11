import { CATALOG_LIMITS, DEFAULT_CATALOG, UNKNOWN_BUDGET } from '#/lib/catalog'
import { audit } from './account-admin'
import { withTransaction } from './db'
import { cleanText, record } from './http'
import { repositories } from './repositories'
import type { Catalog } from '#/lib/catalog'

const CATALOG_KEY = 'catalog'

let cached: { value: Catalog; until: number } | null = null

/** Danh mục hiện hành; giữ trong bộ nhớ 30 giây để không đọc CSDL mỗi yêu cầu. */
export async function getCatalog(): Promise<Catalog> {
  if (cached && cached.until > Date.now()) return cached.value
  const value =
    (await repositories().settings.get<Catalog>(CATALOG_KEY)) ?? DEFAULT_CATALOG
  cached = { value, until: Date.now() + 30_000 }
  return value
}

function cleanList(value: unknown, max: number) {
  if (!Array.isArray(value) || value.length > max) return null
  const items: Array<string> = []
  for (const entry of value as Array<unknown>) {
    const item = cleanText(entry, 2, CATALOG_LIMITS.length)
    if (!item || items.includes(item)) return null
    items.push(item)
  }
  return items
}

/**
 * Lưu danh mục. `renames` (tên cũ → tên mới) cập nhật luôn sản phẩm và hồ sơ
 * xưởng đang dùng tên cũ; yêu cầu báo giá đã gửi giữ nguyên tên lúc gửi.
 */
export async function saveCatalog(actor: string, value: unknown) {
  if (!record(value)) return 400
  const productTypes = cleanList(value.productTypes, CATALOG_LIMITS.types)
  const budgets = cleanList(value.budgets, CATALOG_LIMITS.budgets)
  if (!productTypes?.length || !budgets) return 400
  if (!budgets.includes(UNKNOWN_BUDGET)) budgets.push(UNKNOWN_BUDGET)
  const renames = record(value.renames) ? value.renames : {}
  const pairs = Object.entries(renames).filter(
    (pair): pair is [string, string] =>
      typeof pair[1] === 'string' &&
      pair[0] !== pair[1] &&
      productTypes.includes(pair[1]),
  )

  await withTransaction(async (client) => {
    await repositories(client).settings.set(CATALOG_KEY, {
      productTypes,
      budgets,
    })
    for (const [from, to] of pairs) {
      await client.query(
        'UPDATE artisan_products SET product_type = $2 WHERE product_type = $1',
        [from, to],
      )
      await client.query(
        `UPDATE artisan_workshops SET product_types = array_replace(product_types, $1, $2)
         WHERE $1 = ANY(product_types)`,
        [from, to],
      )
    }
    await audit(
      client,
      actor,
      'save-settings',
      null,
      `${productTypes.length} loại sản phẩm, ${budgets.length} mức ngân sách${
        pairs.length
          ? `; đổi tên ${pairs.map((p) => `${p[0]} → ${p[1]}`).join(', ')}`
          : ''
      }`,
    )
  })
  cached = null
  return 200
}
