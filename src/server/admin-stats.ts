import { QUOTE_STATUSES } from '#/data/types'
import { STAT_RANGES } from '#/lib/admin-stats'
import { isoDate } from '#/lib/quote'
import { QUOTATION_STATES } from '#/lib/quotation'
import { database } from './db'
import { quoteCode } from './quotes'
import { DELIVERED_SALES_SQL, getRevenueStats } from './revenue'
import type { AdminStats, QuoteStage, StatRange } from '#/lib/admin-stats'
import type { QuotationState } from '#/lib/quotation'
import type { QuoteStatus } from '#/data/types'

const ZONE = `'Asia/Ho_Chi_Minh'`

/**
 * Mỗi yêu cầu một dòng, kèm các đại lượng dùng chung cho mọi thống kê.
 * - deal: khách đã chấp nhận một chào giá (luồng trực tiếp) hoặc Ban quản lý
 *   đã chuyển yêu cầu sang "Đang xử lý"/"Hoàn tất" (luồng phân bổ cũ).
 * - value: đơn giá được chấp nhận × số lượng; luồng cũ không có đơn giá nên 0.
 */
const FACTS = `
  SELECT f.*,
    CASE WHEN f.finished THEN 'done' WHEN f.deal THEN 'active' ELSE 'waiting' END AS stage
  FROM (
    SELECT q.id, q.created_at, q.request, q.status, q.flow_state, q.allocations, q.allocation_plan,
      (q.request->>'quantity')::bigint AS quantity,
      (q.created_at AT TIME ZONE ${ZONE}) AS local_at,
      (q.flow_state IN ('accepted', 'in-production', 'delivered')
        OR (q.flow_state IS NULL AND q.status IN ('in-progress', 'completed'))) AS deal,
      (q.flow_state = 'delivered' OR (q.flow_state IS NULL AND q.status = 'completed')) AS finished,
      CASE WHEN q.allocation_plan THEN COALESCE((SELECT SUM(p.unit_price::bigint*p.quantity)
        FROM quote_assignments p WHERE p.quote_id=q.id AND p.state<>'proposed'),0)
        ELSE COALESCE(i.unit_price::bigint * (q.request->>'quantity')::bigint, 0) END AS value
    FROM quotes q
    LEFT JOIN quote_invitations i ON i.quote_id = q.id AND i.id = q.accepted_invitation_id
    WHERE q.flow_state IS DISTINCT FROM 'draft'
  ) f`

const IN_RANGE = `created_at >= CURRENT_TIMESTAMP - make_interval(days => $1)`
const IN_PREVIOUS = `created_at < CURRENT_TIMESTAMP - make_interval(days => $1)
  AND created_at >= CURRENT_TIMESTAMP - make_interval(days => $1 * 2)`

type Row = Record<string, number>

export async function getAdminStats(range: StatRange): Promise<AdminStats> {
  const db = database()
  const days = STAT_RANGES[range].days
  const today = isoDate(0)
  const inAWeek = isoDate(7)
  const inTwoWeeks = isoDate(14)

  const [
    summary,
    stages,
    monthly,
    productTypes,
    budgets,
    responses,
    topArtisans,
    upcoming,
    community,
    revenue,
  ] = await Promise.all([
    db.query<Row>(
      `SELECT
         COUNT(*) FILTER (WHERE ${IN_RANGE})::int AS current,
         COUNT(*) FILTER (WHERE ${IN_PREVIOUS})::int AS previous,
         COALESCE(SUM(quantity) FILTER (WHERE ${IN_RANGE}), 0)::float8 AS quantity,
         COUNT(*) FILTER (WHERE ${IN_RANGE} AND (
           jsonb_array_length(allocations) > 0 OR EXISTS (
             SELECT 1 FROM quote_invitations o WHERE o.quote_id = facts.id AND o.response = 'offered'
           )))::int AS answered,
         COUNT(*) FILTER (WHERE ${IN_RANGE} AND deal)::int AS deals,
         COUNT(*) FILTER (WHERE ${IN_PREVIOUS} AND deal)::int AS "previousDeals",
         COALESCE(SUM(value) FILTER (WHERE ${IN_RANGE} AND deal), 0)::float8 AS value,
         COALESCE(SUM(value) FILTER (WHERE ${IN_PREVIOUS} AND deal), 0)::float8 AS "previousValue",
         COUNT(*) FILTER (WHERE ${IN_RANGE} AND finished)::int AS done,
         COUNT(*) FILTER (WHERE (flow_state IS NULL AND status = 'new'
           AND jsonb_array_length(allocations) = 0) OR
           (flow_state IN ('sent','bidding') AND NOT allocation_plan AND quantity >= 2))::int AS unallocated,
         COUNT(*) FILTER (WHERE NOT finished AND request->>'deadline' <= $2
           AND (deal OR request->>'deadline' >= $3))::int AS "dueSoon",
         COUNT(*) FILTER (WHERE flow_state = 'sent'
           AND created_at < CURRENT_TIMESTAMP - interval '3 days')::int AS stale
       FROM (${FACTS}) facts`,
      [days, inAWeek, today],
    ),
    db.query<{ stage: QuoteStage; count: number }>(
      `SELECT stage, COUNT(*)::int AS count FROM (${FACTS}) facts
       WHERE ${IN_RANGE} GROUP BY stage`,
      [days],
    ),
    db.query<{
      month: string
      quotes: number
      quantity: number
      deals: number
      value: number
    }>(
      `WITH months AS (
         SELECT generate_series(
           date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE ${ZONE}) - interval '11 months',
           date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE ${ZONE}),
           interval '1 month') AS month
       )
       SELECT to_char(m.month, 'YYYY-MM') AS month,
         COUNT(f.id)::int AS quotes,
         COALESCE(SUM(f.quantity), 0)::float8 AS quantity,
         COUNT(f.id) FILTER (WHERE f.deal)::int AS deals,
         COALESCE(SUM(f.value) FILTER (WHERE f.deal), 0)::float8 AS value
       FROM months m
       LEFT JOIN (${FACTS}) f ON date_trunc('month', f.local_at) = m.month
       GROUP BY m.month ORDER BY m.month`,
    ),
    db.query<{ productType: string; quotes: number; quantity: number }>(
      `SELECT request->>'productType' AS "productType", COUNT(*)::int AS quotes,
         COALESCE(SUM(quantity), 0)::float8 AS quantity
       FROM (${FACTS}) facts WHERE ${IN_RANGE}
       GROUP BY 1 ORDER BY quantity DESC, quotes DESC, 1`,
      [days],
    ),
    db.query<{ budget: string; quotes: number }>(
      `SELECT request->>'budget' AS budget, COUNT(*)::int AS quotes
       FROM quotes WHERE ${IN_RANGE} AND flow_state IS DISTINCT FROM 'draft'
       GROUP BY 1`,
      [days],
    ),
    db.query<Row>(
      `SELECT COUNT(*)::int AS invited,
         COUNT(*) FILTER (WHERE i.response = 'offered')::int AS offered,
         COUNT(*) FILTER (WHERE i.response = 'declined')::int AS declined,
         COUNT(*) FILTER (WHERE i.response = 'pending')::int AS pending
       FROM quote_invitations i JOIN quotes q ON q.id = i.quote_id
       WHERE q.${IN_RANGE}`,
      [days],
    ),
    db.query<{
      email: string
      name: string
      workshop: string | null
      invited: number
      offered: number
      declined: number
      won: number
      value: number
    }>(
      `WITH invitations AS (
         SELECT i.artisan_email, COUNT(*)::int AS invited,
           COUNT(*) FILTER (WHERE i.response = 'offered')::int AS offered,
           COUNT(*) FILTER (WHERE i.response = 'declined')::int AS declined,
           COUNT(*) FILTER (WHERE q.accepted_invitation_id = i.id OR EXISTS (
             SELECT 1 FROM quote_assignments p WHERE p.quote_id=q.id AND p.invitation_id=i.id AND p.state<>'proposed'
           ))::int AS won
         FROM quote_invitations i JOIN quotes q ON q.id = i.quote_id
         WHERE q.${IN_RANGE} AND q.flow_state IS DISTINCT FROM 'draft'
         GROUP BY i.artisan_email
       ), sales AS (
         SELECT artisan_email, SUM(value)::float8 AS value
         FROM (${DELIVERED_SALES_SQL}) delivered
         WHERE delivered_at >= CURRENT_TIMESTAMP - make_interval(days => $1)
         GROUP BY artisan_email
       )
       SELECT a.email, COALESCE(NULLIF(a.display_name, ''), w.name, a.email) AS name,
         w.name AS workshop, COALESCE(i.invited, 0) AS invited,
         COALESCE(i.offered, 0) AS offered, COALESCE(i.declined, 0) AS declined,
         COALESCE(i.won, 0) AS won, COALESCE(s.value, 0)::float8 AS value
       FROM accounts a
       LEFT JOIN artisan_workshops w ON w.account_email = a.email
       LEFT JOIN invitations i ON i.artisan_email = a.email
       LEFT JOIN sales s ON s.artisan_email = a.email
       WHERE i.artisan_email IS NOT NULL OR s.artisan_email IS NOT NULL
       ORDER BY value DESC, won DESC, offered DESC, name
       LIMIT 5`,
      [days],
    ),
    db.query<{
      id: string
      request: {
        name: string
        organization: string
        productType: string
        quantity: number
        deadline: string
      }
      flow_state: QuotationState | null
      status: QuoteStatus
    }>(
      // Đơn đã chốt thì kể cả quá hạn; yêu cầu chưa ai nhận mà đã qua hạn giao
      // là yêu cầu bỏ dở, không còn là việc giao hàng.
      `SELECT id, request, flow_state, status FROM (${FACTS}) facts
       WHERE NOT finished AND request->>'deadline' <= $1
         AND (deal OR request->>'deadline' >= $2)
       ORDER BY request->>'deadline', created_at LIMIT 6`,
      [inTwoWeeks, today],
    ),
    db.query<Row>(
      `SELECT
         (SELECT COUNT(*) FROM accounts WHERE role = 'artisan' AND artisan_status = 'pending')::int AS pending,
         (SELECT COUNT(*) FROM accounts WHERE role = 'artisan' AND artisan_status = 'approved')::int AS approved,
         (SELECT COUNT(*) FROM accounts WHERE role = 'artisan' AND artisan_status = 'rejected')::int AS rejected,
         (SELECT COUNT(*) FROM accounts WHERE role = 'customer')::int AS customers,
         (SELECT COUNT(*) FROM artisan_workshops)::int AS workshops,
         (SELECT COUNT(*) FROM artisan_products)::int AS products,
         (SELECT COUNT(*) FROM community_notices WHERE published_at IS NOT NULL)::int AS published,
         (SELECT COUNT(*) FROM community_notices WHERE published_at IS NULL)::int AS drafts`,
    ),
    getRevenueStats(range),
  ])

  const s = summary.rows[0]
  const c = community.rows[0]
  const r = responses.rows[0]
  const stageCounts: Record<QuoteStage, number> = {
    waiting: 0,
    active: 0,
    done: 0,
  }
  for (const row of stages.rows) stageCounts[row.stage] = row.count

  return {
    revenue,
    range,
    today,
    quotes: {
      current: s.current,
      previous: s.previous,
      quantity: s.quantity,
      answered: s.answered,
    },
    deals: {
      current: s.deals,
      previous: s.previousDeals,
      value: s.value,
      previousValue: s.previousValue,
      done: s.done,
    },
    responses: {
      invited: r.invited,
      offered: r.offered,
      declined: r.declined,
      pending: r.pending,
    },
    artisans: {
      pending: c.pending,
      approved: c.approved,
      rejected: c.rejected,
    },
    workshops: c.workshops,
    products: c.products,
    customers: c.customers,
    notices: { published: c.published, drafts: c.drafts },
    stages: stageCounts,
    monthly: monthly.rows.map((month) => ({
      ...month,
      value:
        revenue.monthly.find((sale) => sale.month === month.month)?.value ?? 0,
    })),
    productTypes: productTypes.rows,
    budgets: budgets.rows,
    topArtisans: topArtisans.rows,
    upcoming: upcoming.rows.map((row) => ({
      id: row.id,
      code: quoteCode(row.id),
      name: row.request.name,
      organization: row.request.organization,
      productType: row.request.productType,
      quantity: Number(row.request.quantity),
      deadline: row.request.deadline,
      stateLabel: row.flow_state
        ? QUOTATION_STATES[row.flow_state]
        : QUOTE_STATUSES[row.status],
    })),
    tasks: {
      pendingArtisans: c.pending,
      unallocated: s.unallocated,
      dueSoon: s.dueSoon,
      staleRequests: s.stale,
      draftNotices: c.drafts,
    },
  }
}
