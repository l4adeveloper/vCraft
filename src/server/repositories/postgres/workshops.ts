import { UUID_V4 } from '../../http'
import {
  OPENING_HOURS_FIELDS,
  PUBLIC_OWNER,
  VISIBLE_PRODUCT,
} from '../../public-sql'
import { WORKSHOP_PAGE_LIMITS } from '../contract'
import type { DatabaseSession } from '../../db'
import type { WorkshopRepository } from '../contract'
import type { WorkshopPage, WorkshopSummary } from '#/lib/artisan'

/** Các cột của một thẻ hộ; cần alias `w` (xưởng) và `a` (tài khoản chủ). */
const WORKSHOP_SUMMARY = `w.id, w.name, NULLIF(a.display_name, '') AS "artisanName",
  COALESCE(w.photo_urls[1], (SELECT p.photo_url FROM artisan_products p
    WHERE p.workshop_id = w.id AND ${VISIBLE_PRODUCT}
    ORDER BY p.created_at DESC, p.id DESC LIMIT 1)) AS "coverUrl",
  w.product_types AS "productTypes", w.experience, w.address, ${OPENING_HOURS_FIELDS},
  (SELECT COUNT(*)::int FROM artisan_products p
    WHERE p.workshop_id = w.id AND ${VISIBLE_PRODUCT}) AS "productCount",
  (SELECT COUNT(*)::int FROM production_batches b WHERE b.workshop_id = w.id) AS "batchCount"`

export class PostgresWorkshopRepository implements WorkshopRepository {
  constructor(private readonly db: DatabaseSession) {}

  async listPublic(type?: string) {
    const { rows } = await this.db.query<WorkshopSummary>(
      `SELECT ${WORKSHOP_SUMMARY}
       FROM artisan_workshops w JOIN accounts a ON a.email = w.account_email AND ${PUBLIC_OWNER}
       WHERE $1::text IS NULL OR $1 = ANY(w.product_types) OR EXISTS (
         SELECT 1 FROM artisan_products p
         WHERE p.workshop_id = w.id AND p.product_type = $1 AND ${VISIBLE_PRODUCT})
       ORDER BY "productCount" DESC, w.name, w.id`,
      [type ?? null],
    )
    return rows
  }

  async findPublic(id: string): Promise<WorkshopPage | null> {
    if (!UUID_V4.test(id)) return null
    const { rows } = await this.db.query<
      Omit<WorkshopPage, 'products' | 'batches'>
    >(
      `SELECT ${WORKSHOP_SUMMARY}, w.history, w.photo_urls AS "photoUrls", w.certificates,
         CASE WHEN w.latitude IS NOT NULL THEN ARRAY[w.latitude, w.longitude] END AS position
       FROM artisan_workshops w JOIN accounts a ON a.email = w.account_email AND ${PUBLIC_OWNER}
       WHERE w.id = $1`,
      [id],
    )
    const workshop = rows.at(0)
    if (!workshop) return null
    const [products, batches] = await Promise.all([
      this.db.query<WorkshopPage['products'][number]>(
        `SELECT p.id, p.name, p.price, p.photo_url AS "photoUrl",
                p.product_type AS "productType", p.stock_status AS "stockStatus"
         FROM artisan_products p
         WHERE p.workshop_id = $1 AND ${VISIBLE_PRODUCT}
         ORDER BY p.created_at DESC, p.id DESC LIMIT $2`,
        [id, WORKSHOP_PAGE_LIMITS.products],
      ),
      this.db.query<WorkshopPage['batches'][number]>(
        `SELECT b.code, b.name, jsonb_array_length(b.journal)::int AS milestones,
                b.journal->0->>'date' AS "startedAt", b.journal->-1->>'date' AS "finishedAt",
                (SELECT m->'photoUrls'->>0 FROM jsonb_array_elements(b.journal) WITH ORDINALITY AS e(m, n)
                  WHERE jsonb_array_length(m->'photoUrls') > 0 ORDER BY n LIMIT 1) AS "coverUrl",
                (SELECT COUNT(*)::int FROM artisan_products p
                  WHERE p.batch_id = b.id AND ${VISIBLE_PRODUCT}) AS "productCount"
         FROM production_batches b WHERE b.workshop_id = $1
         ORDER BY b.updated_at DESC, b.id DESC LIMIT $2`,
        [id, WORKSHOP_PAGE_LIMITS.batches],
      ),
    ])
    return { ...workshop, products: products.rows, batches: batches.rows }
  }
}
