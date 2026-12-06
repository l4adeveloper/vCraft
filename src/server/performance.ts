import { STAT_RANGES } from '#/lib/admin-stats'
import { isoDate } from '#/lib/quote'
import { database } from './db'
import { DELIVERED_SALES_SQL } from './revenue'
import type { StatRange, WorkshopPerformance } from '#/lib/admin-stats'

/** Hiệu suất của mọi nghệ nhân đã duyệt trong khoảng thời gian `range`. */
export async function getWorkshopPerformance(range: StatRange) {
  const days = STAT_RANGES[range].days
  const { rows } = await database().query<WorkshopPerformance>(
    `WITH invites AS (
       SELECT i.artisan_email, i.response, i.responded_at, q.created_at, q.flow_state,
         ((q.accepted_invitation_id = i.id) IS TRUE OR EXISTS (
           SELECT 1 FROM quote_assignments p WHERE p.quote_id=q.id AND p.invitation_id=i.id AND p.state<>'proposed'
         )) AS won
       FROM quote_invitations i JOIN quotes q ON q.id = i.quote_id
       WHERE q.created_at >= CURRENT_TIMESTAMP - make_interval(days => $1)
     ), sales AS (
       SELECT artisan_email, COUNT(*)::int AS delivered, SUM(value)::float8 AS value
       FROM (${DELIVERED_SALES_SQL}) delivered
       WHERE delivered_at >= CURRENT_TIMESTAMP - make_interval(days => $1)
       GROUP BY artisan_email
     )
     SELECT a.email, COALESCE(NULLIF(a.display_name, ''), w.name, a.email) AS name,
       w.name AS workshop, w.id AS "workshopId",
       COUNT(i.*)::int AS invited,
       COUNT(i.*) FILTER (WHERE i.response <> 'pending')::int AS responded,
       COUNT(i.*) FILTER (WHERE i.response = 'offered')::int AS offered,
       COUNT(i.*) FILTER (WHERE i.won)::int AS won,
       COALESCE(MAX(s.delivered), 0)::int AS delivered,
       COALESCE(MAX(s.value), 0)::float8 AS value,
       (AVG(EXTRACT(EPOCH FROM (i.responded_at - i.created_at)) / 3600)
         FILTER (WHERE i.responded_at IS NOT NULL))::float8 AS "responseHours",
       COUNT(i.*) FILTER (WHERE i.response = 'pending' AND i.flow_state IN ('sent', 'bidding')
         AND i.created_at < CURRENT_TIMESTAMP - interval '3 days')::int AS overdue,
       (SELECT COUNT(*)::int FROM artisan_products p WHERE p.workshop_id = w.id) AS products,
       COALESCE((SELECT SUM(v.views)::int FROM page_views v JOIN artisan_products p
           ON v.kind = 'product' AND v.target_id = p.id
         WHERE p.workshop_id = w.id AND v.day > $2::date - $1::int), 0) AS views,
       to_char(a.last_sign_in_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "lastSignInAt"
     FROM accounts a
     LEFT JOIN artisan_workshops w ON w.account_email = a.email
     LEFT JOIN invites i ON i.artisan_email = a.email
     LEFT JOIN sales s ON s.artisan_email = a.email
     WHERE a.role = 'artisan' AND a.artisan_status = 'approved'
     GROUP BY a.email, a.display_name, a.last_sign_in_at, w.id, w.name
     ORDER BY value DESC, won DESC, offered DESC, name`,
    [days, isoDate(0)],
  )
  return rows
}
