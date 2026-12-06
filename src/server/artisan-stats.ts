import { STAT_RANGES } from '#/lib/admin-stats'
import { isoDate } from '#/lib/quote'
import { database } from './db'
import { quoteCode } from './quotes'
import { getRevenueStats } from './revenue'
import type { ArtisanStats, ArtisanUpcoming } from '#/lib/artisan-stats'
import type { StatRange } from '#/lib/admin-stats'

const ZONE = `'Asia/Ho_Chi_Minh'`

/**
 * Mỗi lời mời chào giá của xưởng một dòng. `$1` là email nghệ nhân.
 * - won: khách đã chọn chào giá của xưởng.
 * - value: đơn giá xưởng chào × số lượng khách cần.
 */
const INVITES = `
  SELECT i.id AS invitation_id, q.id, q.created_at, q.request,
    CASE WHEN p.state<>'proposed' THEN p.state ELSE q.flow_state END AS flow_state, i.response,
    CASE WHEN p.state<>'proposed' THEN p.unit_price ELSE i.unit_price END AS unit_price,
    CASE WHEN p.state<>'proposed' THEN p.completion_date ELSE i.completion_date END AS completion_date,
    CASE WHEN p.state<>'proposed' THEN p.quantity ELSE (q.request->>'quantity')::bigint END AS quantity,
    ((q.accepted_invitation_id = i.id) IS TRUE OR COALESCE(p.state<>'proposed',FALSE)) AS won,
    CASE WHEN p.state<>'proposed' THEN p.unit_price::bigint*p.quantity
      WHEN q.accepted_invitation_id = i.id
      THEN i.unit_price::bigint * (q.request->>'quantity')::bigint ELSE 0 END AS value
  FROM quote_invitations i JOIN quotes q ON q.id = i.quote_id
  LEFT JOIN quote_assignments p ON p.quote_id=i.quote_id AND p.invitation_id=i.id
  WHERE i.artisan_email = $1 AND q.flow_state IS DISTINCT FROM 'draft'`

/** Đơn lẻ xưởng đã nhận; giá trị đơn được tách riêng với doanh thu đã giao. */
const RETAIL_TAKEN = `('confirmed', 'in-production', 'delivered')`

const IN_RANGE = `created_at >= CURRENT_TIMESTAMP - make_interval(days => $2)`
const IN_PREVIOUS = `created_at < CURRENT_TIMESTAMP - make_interval(days => $2)
  AND created_at >= CURRENT_TIMESTAMP - make_interval(days => $2 * 2)`

type Row = Record<string, number>

export async function getArtisanStats(
  email: string,
  workshopId: string | null,
  range: StatRange,
): Promise<ArtisanStats> {
  const db = database()
  const days = STAT_RANGES[range].days
  const today = isoDate(0)
  const inAWeek = isoDate(7)

  const [
    summary,
    monthly,
    productTypes,
    upcoming,
    views,
    top,
    catalog,
    retail,
    revenue,
  ] = await Promise.all([
    db.query<Row & { ratio: number | null }>(
      `SELECT
           COUNT(*) FILTER (WHERE ${IN_RANGE})::int AS current,
           COUNT(*) FILTER (WHERE ${IN_PREVIOUS})::int AS previous,
           COUNT(*) FILTER (WHERE ${IN_RANGE} AND response = 'offered')::int AS offered,
           COUNT(*) FILTER (WHERE ${IN_RANGE} AND response = 'declined')::int AS declined,
           COUNT(*) FILTER (WHERE ${IN_RANGE} AND response = 'pending')::int AS pending,
           COALESCE(SUM(quantity) FILTER (WHERE ${IN_RANGE}), 0)::float8 AS quantity,
           COUNT(*) FILTER (WHERE ${IN_RANGE} AND won)::int AS won,
           COUNT(*) FILTER (WHERE ${IN_PREVIOUS} AND won)::int AS "previousWon",
           COALESCE(SUM(value) FILTER (WHERE ${IN_RANGE}), 0)::float8 AS value,
           COALESCE(SUM(value) FILTER (WHERE ${IN_PREVIOUS}), 0)::float8 AS "previousValue",
           COUNT(*) FILTER (WHERE ${IN_RANGE} AND won AND flow_state = 'delivered')::int AS delivered,
           AVG(unit_price::float8 / NULLIF((request->>'targetUnitPrice')::float8, 0))
             FILTER (WHERE ${IN_RANGE} AND unit_price IS NOT NULL) AS ratio,
           COUNT(*) FILTER (WHERE response = 'pending' AND flow_state IN ('sent', 'bidding')
             AND request->>'deadline' >= $3)::int AS unanswered,
           COUNT(*) FILTER (WHERE won AND flow_state = 'accepted')::int AS "toStart",
           COUNT(*) FILTER (WHERE won AND flow_state IN ('accepted', 'in-production')
             AND COALESCE(to_char(completion_date, 'YYYY-MM-DD'), request->>'deadline') <= $4)::int AS "dueSoon",
           COUNT(*) FILTER (WHERE won AND flow_state = 'in-production' AND NOT EXISTS (
             SELECT 1 FROM quote_progress p WHERE p.quote_id = invites.id
               AND (p.invitation_id IS NULL OR p.invitation_id=invites.invitation_id)
               AND p.created_at > CURRENT_TIMESTAMP - interval '7 days'))::int AS "staleProgress"
         FROM (${INVITES}) invites`,
      [email, days, today, inAWeek],
    ),
    db.query<ArtisanStats['monthly'][number]>(
      `WITH months AS (
           SELECT generate_series(
             date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE ${ZONE}) - interval '11 months',
             date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE ${ZONE}),
             interval '1 month') AS month
         )
         SELECT to_char(m.month, 'YYYY-MM') AS month,
           COUNT(f.id)::int AS invited,
           COUNT(f.id) FILTER (WHERE f.won)::int AS won,
           COALESCE(SUM(f.value), 0)::float8 AS value
         FROM months m
         LEFT JOIN (${INVITES}) f
           ON date_trunc('month', f.created_at AT TIME ZONE ${ZONE}) = m.month
         GROUP BY m.month ORDER BY m.month`,
      [email],
    ),
    db.query<ArtisanStats['productTypes'][number]>(
      `SELECT request->>'productType' AS "productType", COUNT(*)::int AS invitations,
           COALESCE(SUM(quantity), 0)::float8 AS quantity
         FROM (${INVITES}) invites WHERE ${IN_RANGE}
         GROUP BY 1 ORDER BY quantity DESC, invitations DESC, 1`,
      [email, days],
    ),
    db.query<Omit<ArtisanUpcoming, 'code'>>(
      `SELECT id, request->>'productType' AS "productType", quantity::float8 AS quantity,
           request->>'deadline' AS deadline, to_char(completion_date, 'YYYY-MM-DD') AS "completionDate",
           flow_state AS state, unit_price AS "unitPrice",
           (SELECT p.percent FROM quote_progress p WHERE p.quote_id = invites.id
             AND (p.invitation_id IS NULL OR p.invitation_id=invites.invitation_id)
             ORDER BY p.created_at DESC LIMIT 1) AS percent
         FROM (${INVITES}) invites
         WHERE won AND flow_state IN ('accepted', 'in-production')
         ORDER BY COALESCE(to_char(completion_date, 'YYYY-MM-DD'), request->>'deadline'), created_at
         LIMIT 8`,
      [email],
    ),
    db.query<Row>(
      `SELECT
           COALESCE(SUM(v.views) FILTER (WHERE v.kind = 'product' AND v.day > $3::date - $2::int), 0)::int AS products,
           COALESCE(SUM(v.views) FILTER (WHERE v.kind = 'product' AND v.day <= $3::date - $2::int
             AND v.day > $3::date - $2::int::int * 2), 0)::int AS "previousProducts",
           COALESCE(SUM(v.scans) FILTER (WHERE v.kind = 'batch' AND v.day > $3::date - $2::int), 0)::int AS scans,
           COALESCE(SUM(v.scans) FILTER (WHERE v.kind = 'batch' AND v.day <= $3::date - $2::int
             AND v.day > $3::date - $2::int::int * 2), 0)::int AS "previousScans",
           COALESCE(SUM(v.views) FILTER (WHERE v.kind = 'batch' AND v.day > $3::date - $2::int), 0)::int AS "batchViews"
         FROM page_views v
         WHERE (v.kind = 'product' AND v.target_id IN (SELECT id FROM artisan_products WHERE workshop_id = $1))
            OR (v.kind = 'batch' AND v.target_id IN (SELECT id FROM production_batches WHERE workshop_id = $1))`,
      [workshopId, days, today],
    ),
    db.query<{ id: string; name: string; views: number }>(
      `SELECT p.id, p.name, COALESCE(SUM(v.views), 0)::int AS views
         FROM artisan_products p
         LEFT JOIN page_views v ON v.kind = 'product' AND v.target_id = p.id AND v.day > $3::date - $2::int
         WHERE p.workshop_id = $1
         GROUP BY p.id, p.name ORDER BY views DESC, p.name LIMIT 5`,
      [workshopId, days, today],
    ),
    db.query<Row & { gaps: Array<string> }>(
      `SELECT
           (SELECT COUNT(*)::int FROM artisan_products WHERE workshop_id = $1) AS products,
           (SELECT COUNT(*)::int FROM artisan_products WHERE workshop_id = $1 AND hidden) AS hidden,
           (SELECT COUNT(*)::int FROM artisan_products WHERE workshop_id = $1 AND product_type IS NULL) AS untyped,
           (SELECT COUNT(*)::int FROM artisan_products WHERE workshop_id = $1 AND stock_status = 'out-of-stock') AS "outOfStock",
           (SELECT COUNT(*)::int FROM artisan_products WHERE workshop_id = $1 AND moderation_note IS NOT NULL)
             + (SELECT COUNT(*)::int FROM artisan_workshops WHERE id = $1 AND moderation_note IS NOT NULL) AS moderated,
           (SELECT COUNT(*)::int FROM production_batches WHERE workshop_id = $1) AS batches,
           COALESCE((SELECT array_remove(ARRAY[
              CASE WHEN latitude IS NULL THEN 'vị trí trên bản đồ' END,
              CASE WHEN cardinality(product_types) = 0 THEN 'loại sản phẩm nhận làm' END,
              CASE WHEN visit_days IS NULL AND NOT appointment_only THEN 'giờ đón khách' END,
              CASE WHEN cardinality(photo_urls) = 0 THEN 'ảnh xưởng' END
            ], NULL) FROM artisan_workshops WHERE id = $1), ARRAY['hồ sơ xưởng']) AS gaps`,
      [workshopId],
    ),
    db.query<Row>(
      `SELECT
           COUNT(*) FILTER (WHERE status = 'placed')::int AS placed,
           COUNT(*) FILTER (WHERE ${IN_RANGE} AND status IN ${RETAIL_TAKEN})::int AS current,
           COALESCE(SUM(unit_price::bigint * quantity) FILTER (WHERE ${IN_RANGE}
             AND status IN ${RETAIL_TAKEN}), 0)::float8 AS value,
           COALESCE(SUM(unit_price::bigint * quantity) FILTER (WHERE ${IN_PREVIOUS}
             AND status IN ${RETAIL_TAKEN}), 0)::float8 AS "previousValue",
           COUNT(*) FILTER (WHERE ${IN_RANGE} AND status = 'delivered')::int AS delivered,
           COUNT(*) FILTER (WHERE status IN ('confirmed', 'in-production')
             AND completion_date <= $3::date)::int AS "dueSoon"
         FROM retail_orders WHERE workshop_id = $1`,
      [workshopId, days, inAWeek],
    ),
    getRevenueStats(range, email),
  ])

  const s = summary.rows[0]
  const r = retail.rows[0]
  const revenueByMonth = new Map(
    revenue.monthly.map((row) => [row.month, row.value]),
  )
  const c = catalog.rows[0]
  const v = views.rows[0]
  return {
    revenue,
    range,
    today,
    invitations: {
      current: s.current,
      previous: s.previous,
      offered: s.offered,
      declined: s.declined,
      pending: s.pending,
      quantity: s.quantity,
    },
    won: {
      current: s.won,
      previous: s.previousWon,
      value: s.value,
      previousValue: s.previousValue,
      delivered: s.delivered,
    },
    offerVsTarget: s.ratio,
    // Doanh thu theo thời điểm giao thực tế, không theo tháng tạo đơn.
    monthly: monthly.rows.map((month) => ({
      ...month,
      value: revenueByMonth.get(month.month) ?? 0,
    })),
    retail: {
      current: r.current,
      value: r.value,
      previousValue: r.previousValue,
      delivered: r.delivered,
    },
    productTypes: productTypes.rows,
    views: {
      products: v.products,
      previousProducts: v.previousProducts,
      scans: v.scans,
      previousScans: v.previousScans,
      batchViews: v.batchViews,
      top: top.rows.filter((row) => row.views > 0),
    },
    tasks: {
      retailPlaced: r.placed,
      unanswered: s.unanswered,
      toStart: s.toStart,
      dueSoon: s.dueSoon + r.dueSoon,
      staleProgress: s.staleProgress,
      untyped: c.untyped,
      outOfStock: c.outOfStock,
      moderated: c.moderated,
      profileGaps: c.gaps,
    },
    upcoming: upcoming.rows.map(({ id, ...row }) => ({
      ...row,
      id,
      code: quoteCode(id),
    })),
    catalog: { products: c.products, hidden: c.hidden, batches: c.batches },
  }
}
