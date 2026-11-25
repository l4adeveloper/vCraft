import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { ADMIN_TABS, DEFAULT_RANGE, isStatRange } from '#/lib/admin-stats'
import { getAdminStats } from './admin-stats'
import { currentAdmin } from './auth'
import { getAdminNotices } from './community-store'
import { database } from './db'
import { record } from './http'
import { getQuoteWorkshops, getQuotes } from './quotes'
import type { AdminTab, StatRange } from '#/lib/admin-stats'
import type { ArtisanRegistration } from '#/lib/account'

export interface AdminDashboardQuery {
  tab: AdminTab
  page: number
  range: StatRange
  q: string
}

function readQuery(input: unknown): AdminDashboardQuery {
  const value = record(input) ? input : {}
  return {
    tab:
      typeof value.tab === 'string' && Object.hasOwn(ADMIN_TABS, value.tab)
        ? (value.tab as AdminTab)
        : 'overview',
    page:
      typeof value.page === 'number' && Number.isSafeInteger(value.page)
        ? value.page
        : 1,
    range: isStatRange(value.range) ? value.range : DEFAULT_RANGE,
    q: typeof value.q === 'string' ? value.q.slice(0, 120) : '',
  }
}

/** Chỉ tải phần dữ liệu tab đang mở cần; danh sách hộ và tin dùng cho huy hiệu ở thanh bên. */
export const getAdminDashboard = createServerFn()
  .validator(readQuery)
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const admin = await currentAdmin()
    if (!admin) return null
    const [stats, quotes, workshops, registrations, notices] =
      await Promise.all([
        data.tab === 'overview' ? getAdminStats(data.range) : null,
        data.tab === 'quotes' ? getQuotes(data.page, data.q) : null,
        data.tab === 'quotes' ? getQuoteWorkshops() : [],
        database().query<ArtisanRegistration>(
          `SELECT a.email, a.display_name AS "displayName", a.artisan_status AS status,
                  w.name AS "workshopName"
           FROM accounts a LEFT JOIN artisan_workshops w ON w.account_email = a.email
           WHERE a.role = 'artisan'
           ORDER BY CASE a.artisan_status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
                    a.display_name NULLS LAST, a.email`,
        ),
        getAdminNotices(),
      ])
    return {
      admin,
      stats,
      quotes: quotes ?? { quotes: [], total: 0, page: 1, pages: 1 },
      workshops,
      registrations: registrations.rows,
      notices,
    }
  })
