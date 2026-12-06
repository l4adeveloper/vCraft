import { STAT_RANGES } from '#/lib/admin-stats'
import { database } from './db'
import type { StatRange } from '#/lib/admin-stats'
import type { RevenueStats } from '#/lib/revenue'

/** Một dòng cho mỗi đơn/phần phân bổ đã giao, theo giá đã được khách chấp nhận. */
export const DELIVERED_SALES_SQL = `
  SELECT * FROM (
    SELECT q.id, 'wholesale'::text AS kind, i.artisan_email,
      i.unit_price::bigint * (q.request->>'quantity')::bigint AS value,
      q.delivered_at
    FROM quotes q
    JOIN quote_invitations i ON i.quote_id = q.id AND i.id = q.accepted_invitation_id
    WHERE q.flow_state = 'delivered' AND NOT q.allocation_plan
    UNION ALL
    SELECT q.id, 'wholesale'::text AS kind, i.artisan_email,
      p.unit_price::bigint * p.quantity AS value, p.delivered_at
    FROM quote_assignments p JOIN quotes q ON q.id=p.quote_id
    JOIN quote_invitations i ON i.quote_id=p.quote_id AND i.id=p.invitation_id
    WHERE q.allocation_plan AND p.state='delivered'
    UNION ALL
    SELECT o.id, 'retail'::text AS kind, w.account_email AS artisan_email,
      o.unit_price::bigint * o.quantity AS value, o.delivered_at
    FROM retail_orders o JOIN artisan_workshops w ON w.id = o.workshop_id
    WHERE o.status = 'delivered'
  ) sales
  WHERE delivered_at IS NULL OR delivered_at <= CURRENT_TIMESTAMP`

export async function getRevenueStats(
  range: StatRange,
  email: string | null = null,
): Promise<RevenueStats> {
  const inRange = `delivered_at >= CURRENT_TIMESTAMP - make_interval(days => $2)`
  const { rows } = await database().query<RevenueStats>(
    `WITH sales AS (${DELIVERED_SALES_SQL}),
     scoped AS (SELECT * FROM sales WHERE $1::text IS NULL OR artisan_email = $1),
     months AS (
       SELECT generate_series(
         date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '11 months',
         date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh'),
         interval '1 month') AS month
     ), monthly AS (
       SELECT to_char(m.month, 'YYYY-MM') AS month,
         COALESCE(SUM(s.value), 0)::float8 AS value,
         COUNT(DISTINCT (s.kind, s.id)) FILTER (WHERE s.id IS NOT NULL)::int AS orders
       FROM months m LEFT JOIN scoped s
         ON date_trunc('month', s.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh') = m.month
       GROUP BY m.month ORDER BY m.month
     )
     SELECT
       COALESCE(SUM(value) FILTER (WHERE ${inRange}), 0)::float8 AS value,
       COALESCE(SUM(value) FILTER (WHERE delivered_at < CURRENT_TIMESTAMP - make_interval(days => $2)
         AND delivered_at >= CURRENT_TIMESTAMP - make_interval(days => $2 * 2)), 0)::float8 AS "previousValue",
       COUNT(DISTINCT (kind,id)) FILTER (WHERE ${inRange})::int AS orders,
       COUNT(DISTINCT id) FILTER (WHERE ${inRange} AND kind = 'wholesale')::int AS "wholesaleOrders",
       COUNT(DISTINCT id) FILTER (WHERE ${inRange} AND kind = 'retail')::int AS "retailOrders",
       COALESCE(SUM(value), 0)::float8 AS "allTimeValue", COUNT(DISTINCT (kind,id))::int AS "allTimeOrders",
       COALESCE(SUM(value) FILTER (WHERE delivered_at IS NULL), 0)::float8 AS "undatedValue",
       COUNT(DISTINCT (kind,id)) FILTER (WHERE delivered_at IS NULL)::int AS "undatedOrders",
       COUNT(DISTINCT (kind,id)) FILTER (WHERE delivered_at >= (
         (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '11 months')
         AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS "chartOrders",
       (SELECT jsonb_agg(jsonb_build_object('month', month, 'value', value, 'orders', orders)
         ORDER BY month) FROM monthly) AS monthly
     FROM scoped`,
    [email, STAT_RANGES[range].days],
  )
  return rows[0]
}

/** Dùng chung nguồn doanh thu với dashboard khi xuất CSV đơn hàng. */
export async function getRevenueEntries(email: string) {
  const { rows } = await database().query<{
    id: string
    kind: 'wholesale' | 'retail'
    value: number
    deliveredAt: string | null
  }>(
    `SELECT id, kind, value::float8 AS value,
       to_char(delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI') AS "deliveredAt"
     FROM (${DELIVERED_SALES_SQL}) sales WHERE artisan_email = $1`,
    [email],
  )
  return rows
}
