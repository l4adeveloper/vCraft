import { createFileRoute, redirect } from '@tanstack/react-router'
import { AccountsPanel } from '#/components/admin/AccountsPanel'
import { AdminShell } from '#/components/admin/AdminShell'
import { DashPanel } from '#/components/admin/dash-parts'
import { ManageQuotes } from '#/components/admin/ManageQuotes'
import { ModerationPanel } from '#/components/admin/ModerationPanel'
import { PerformancePanel } from '#/components/admin/PerformancePanel'
import { SettingsPanel } from '#/components/admin/SettingsPanel'
import { useCatalog } from '#/lib/use-catalog'
import { NotificationBell } from '#/components/notifications/NotificationBell'
import {
  ArtisanRegistrations,
  ManageNotices,
} from '#/components/admin/GovernancePanels'
import { Overview } from '#/components/admin/Overview'
import { ACCOUNT_ROLES, ACCOUNT_STATES } from '#/lib/account-admin'
import { ADMIN_TABS, DEFAULT_RANGE, isStatRange } from '#/lib/admin-stats'
import { formatNumber } from '#/lib/format'
import { getAdminDashboard } from '#/server/admin'
import type { AccountState } from '#/lib/account-admin'
import type { AccountRole } from '#/lib/account'
import type { AdminTab, StatRange } from '#/lib/admin-stats'
import './admin-dashboard.css'

interface AdminSearch {
  tab?: Exclude<AdminTab, 'overview'>
  page?: number
  range?: StatRange
  q?: string
  compose?: boolean
  role?: AccountRole
  state?: AccountState
}

export const Route = createFileRoute('/admin')({
  validateSearch: (search: Record<string, unknown>): AdminSearch => ({
    tab:
      typeof search.tab === 'string' &&
      search.tab !== 'overview' &&
      Object.hasOwn(ADMIN_TABS, search.tab)
        ? (search.tab as AdminSearch['tab'])
        : undefined,
    page:
      typeof search.page === 'number' &&
      Number.isSafeInteger(search.page) &&
      search.page > 1
        ? search.page
        : undefined,
    range:
      isStatRange(search.range) && search.range !== DEFAULT_RANGE
        ? search.range
        : undefined,
    // Ô tìm kiếm gửi biểu mẫu GET nên giá trị có thể là số.
    q:
      (typeof search.q === 'string' || typeof search.q === 'number') &&
      String(search.q).trim()
        ? String(search.q).trim().slice(0, 120)
        : undefined,
    compose: search.compose === true || search.compose === 'true' || undefined,
    role:
      typeof search.role === 'string' &&
      Object.hasOwn(ACCOUNT_ROLES, search.role)
        ? (search.role as AccountRole)
        : undefined,
    state:
      typeof search.state === 'string' &&
      Object.hasOwn(ACCOUNT_STATES, search.state)
        ? (search.state as AccountState)
        : undefined,
  }),
  loaderDeps: ({ search }) => ({
    tab: search.tab ?? 'overview',
    page: search.page ?? 1,
    range: search.range ?? DEFAULT_RANGE,
    q: search.q ?? '',
    role: search.role,
    state: search.state,
  }),
  loader: async ({ deps }) => {
    const data = await getAdminDashboard({ data: deps })
    if (!data) throw redirect({ to: '/login', replace: true })
    return data
  },
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  head: () => ({
    meta: [
      { title: 'Quản trị làng nghề — vCraft' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: AdminDashboard,
})

function AdminDashboard() {
  const {
    admin,
    stats,
    registrations,
    notices,
    accounts,
    log,
    moderation,
    resubmitted,
    performance,
  } = Route.useLoaderData()
  const catalog = useCatalog()
  const search = Route.useSearch()
  const tab: AdminTab = search.tab ?? 'overview'
  const pending = registrations.filter(
    ({ status }) => status === 'pending',
  ).length
  const drafts = notices.filter(({ publishedAt }) => !publishedAt).length
  const name = admin.displayName?.trim() || admin.email.split('@')[0]

  return (
    <AdminShell
      tab={tab}
      admin={admin}
      badges={{ artisans: pending, notices: drafts, moderation: resubmitted }}
      query={search.q ?? ''}
      tools={<NotificationBell />}
    >
      {tab === 'overview' && stats && <Overview stats={stats} name={name} />}
      {tab === 'artisans' && (
        <DashPanel
          title="Hộ gia đình"
          subtitle={`${formatNumber(registrations.length)} hồ sơ · ${formatNumber(pending)} chờ duyệt`}
        >
          <div className="dash-card dash-card--flush">
            <ArtisanRegistrations registrations={registrations} />
          </div>
        </DashPanel>
      )}
      {tab === 'notices' && (
        <DashPanel
          title="Tin cộng đồng"
          subtitle={`${formatNumber(notices.length - drafts)} tin đã đăng · ${formatNumber(drafts)} bản nháp`}
        >
          <div className="dash-card dash-card--flush">
            <ManageNotices notices={notices} compose={search.compose} />
          </div>
        </DashPanel>
      )}
      {tab === 'quotes' && <ManageQuotes />}
      {tab === 'settings' && (
        // Tải lại danh mục sau khi lưu thì dựng lại form với tên mới.
        <SettingsPanel key={JSON.stringify(catalog)} catalog={catalog} />
      )}
      {tab === 'performance' && performance && (
        <PerformancePanel
          rows={performance}
          range={search.range ?? DEFAULT_RANGE}
        />
      )}
      {tab === 'moderation' && moderation && (
        <ModerationPanel queue={moderation} query={search.q ?? ''} />
      )}
      {tab === 'accounts' && accounts && (
        <AccountsPanel
          list={accounts}
          log={log}
          self={admin.email}
          search={{ q: search.q, role: search.role, state: search.state }}
        />
      )}
    </AdminShell>
  )
}
