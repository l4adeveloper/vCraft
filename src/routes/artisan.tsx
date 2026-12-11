import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { DashIcon, DashShell, NavBadge } from '#/components/admin/AdminShell'
import { DashPanel } from '#/components/admin/dash-parts'
import { ArtisanTabContent } from '#/components/artisan/ArtisanTabs'
import { NotificationBell } from '#/components/notifications/NotificationBell'
import { accountPage } from '#/lib/account'
import { DEFAULT_RANGE, isStatRange } from '#/lib/admin-stats'
import { ARTISAN_TABS } from '#/lib/artisan-stats'
import { cx } from '#/lib/format'
import { canBid } from '#/lib/quotation'
import { getArtisanDashboard } from '#/server/artisan'
import type { ArtisanTab } from '#/lib/artisan-stats'
import type { StatRange } from '#/lib/admin-stats'
import './artisan.css'
import './batch.css'
import './admin-dashboard.css'

interface ArtisanSearch {
  tab?: Exclude<ArtisanTab, 'overview'>
  range?: StatRange
  order?: string
}

const TAB_ICONS = {
  overview: 'overview',
  account: 'accounts',
  quotes: 'quotes',
  orders: 'batches',
  products: 'products',
  batches: 'batches',
  profile: 'profile',
} as const

export const Route = createFileRoute('/artisan')({
  validateSearch: (search: Record<string, unknown>): ArtisanSearch => ({
    tab:
      typeof search.tab === 'string' &&
      search.tab !== 'overview' &&
      Object.hasOwn(ARTISAN_TABS, search.tab)
        ? (search.tab as ArtisanSearch['tab'])
        : undefined,
    range:
      isStatRange(search.range) && search.range !== DEFAULT_RANGE
        ? search.range
        : undefined,
    order:
      search.tab === 'orders' && typeof search.order === 'string'
        ? search.order
        : undefined,
  }),
  loaderDeps: ({ search }) => ({
    tab: search.tab ?? 'overview',
    range: search.range ?? DEFAULT_RANGE,
  }),
  loader: async ({ deps }) => {
    const dashboard = await getArtisanDashboard({ data: deps })
    if (dashboard.role !== 'artisan') {
      throw redirect({
        to: dashboard.role ? accountPage(dashboard.role) : '/login',
        replace: true,
      })
    }
    return dashboard
  },
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  head: () => ({
    meta: [
      { title: 'Xưởng của tôi — vCraft' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ArtisanWorkspace,
})

function ArtisanWorkspace() {
  const data = Route.useLoaderData()
  const { account, profile, products, invitations } = data
  const tab: ArtisanTab = Route.useSearch().tab ?? 'overview'
  const name =
    profile?.name ?? account.displayName?.trim() ?? account.email.split('@')[0]
  const approved = account.artisanStatus === 'approved'
  const sections: Array<ArtisanTab> = approved
    ? (Object.keys(ARTISAN_TABS) as Array<ArtisanTab>)
    : ['account']

  const unanswered = invitations.filter(
    (quote) =>
      !quote.hidden && quote.response === 'pending' && canBid(quote.state),
  ).length
  const openOrders = invitations.filter(
    (quote) => quote.selected && quote.state !== 'delivered',
  ).length
  const badges: Partial<Record<ArtisanTab, number>> = {
    quotes: unanswered,
    orders:
      openOrders +
      data.retailOrders.filter((order) => order.status === 'placed').length,
    products: products.filter((product) => product.productType === null).length,
    profile: profile ? 0 : 1,
  }

  return (
    <DashShell
      area="Xưởng"
      shoppingLinks
      ariaLabel="Điều hướng khu làm việc"
      tools={<NotificationBell />}
      user={{
        name: account.displayName?.trim() || name,
        role: profile?.name ?? 'Nghệ nhân',
      }}
      nav={sections.map((section) => (
        <Link
          key={section}
          to="/artisan"
          search={{ tab: section === 'overview' ? undefined : section }}
          className={cx('dash-nav__link', section === tab && 'is-active')}
          aria-current={section === tab ? 'page' : undefined}
          preload={false}
        >
          <DashIcon name={TAB_ICONS[section]} />
          <span>{ARTISAN_TABS[section]}</span>
          <NavBadge count={badges[section] ?? 0} />
        </Link>
      ))}
    >
      {approved || tab === 'account' ? (
        <ArtisanTabContent tab={tab} name={account.displayName ?? name} />
      ) : (
        <DashPanel
          title={
            account.artisanStatus === 'rejected'
              ? 'Tài khoản chưa được chấp thuận'
              : 'Đang chờ duyệt tài khoản'
          }
          subtitle={
            account.artisanStatus === 'rejected'
              ? 'Liên hệ Hội làng nghề nếu bạn cần xác minh lại thông tin hộ gia đình'
              : 'Hội làng nghề sẽ xác minh thông tin hộ gia đình trước khi bạn có thể quản lý xưởng và đăng sản phẩm'
          }
        />
      )}
    </DashShell>
  )
}
