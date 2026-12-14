import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { DashIcon, DashShell } from '#/components/admin/AdminShell'
import { AccountSettings } from '#/components/artisan/WorkspaceForms'
import { FilteredOrderList } from '#/components/orders/FilteredOrderList'
import {
  BuyerDraft,
  BuyerQuotation,
} from '#/components/quotation/QuotationCards'
import { NotificationBell } from '#/components/notifications/NotificationBell'
import { BuyerRetailOrder } from '#/components/orders/RetailOrderCards'
import { accountPage } from '#/lib/account'
import { cx } from '#/lib/format'
import { QUOTATION_STATES, isQuoteDeclined } from '#/lib/quotation'
import { getBuyerDashboard } from '#/server/account'
import { useExplore } from '#/state/explore'
import { useSessionRole } from '#/state/session'
import type { QuoteStatus } from '#/data/types'
import type { DirectQuote } from '#/lib/quotation'
import type { RetailStatus } from '#/lib/retail'
import './artisan.css'
import './admin-dashboard.css'

const BUYER_TABS = [
  { id: 'account', label: 'Tài khoản', icon: 'accounts' },
  { id: 'orders', label: 'Đơn mua của tôi', icon: 'batches' },
] as const
type BuyerSearch = { tab?: (typeof BUYER_TABS)[number]['id'] }

const QUOTE_STATUS_LABELS = {
  sent: QUOTATION_STATES.sent,
  bidding: QUOTATION_STATES.bidding,
  accepted: QUOTATION_STATES.accepted,
  'in-production': QUOTATION_STATES['in-production'],
  delivered: QUOTATION_STATES.delivered,
  declined: 'Bị từ chối',
} as const
const RETAIL_STATUS_LABELS = { ...QUOTE_STATUS_LABELS, cancelled: 'Đã hủy' }
type OrderStatus = keyof typeof RETAIL_STATUS_LABELS

const RETAIL_ORDER_STATUS: Record<RetailStatus, OrderStatus> = {
  placed: 'sent',
  confirmed: 'accepted',
  'in-production': 'in-production',
  delivered: 'delivered',
  declined: 'declined',
  cancelled: 'cancelled',
}

const LEGACY_QUOTE_STATUS: Record<QuoteStatus, OrderStatus> = {
  new: 'sent',
  'in-progress': 'bidding',
  completed: 'delivered',
}

function quoteOrderStatus({
  direct,
  status,
}: {
  direct: DirectQuote | null
  status: QuoteStatus
}): OrderStatus {
  if (!direct) return LEGACY_QUOTE_STATUS[status]
  return isQuoteDeclined(direct) ? 'declined' : direct.state
}

export const Route = createFileRoute('/account')({
  validateSearch: (search: Record<string, unknown>): BuyerSearch => ({
    tab:
      search.tab === 'account' || search.tab === 'orders'
        ? search.tab
        : undefined,
  }),
  loader: async () => {
    const { account, quotes, drafts, orders } = await getBuyerDashboard()
    if (!account) throw redirect({ to: '/login', replace: true })
    return { account, quotes, drafts, orders }
  },
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  head: () => ({
    meta: [
      { title: 'Tài khoản — vCraft' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Account,
})

function Account() {
  const {
    account: { displayName, email, role },
  } = Route.useLoaderData()
  const tab = Route.useSearch().tab ?? 'orders'

  return (
    <DashShell
      mobileNavigation
      ariaLabel="Điều hướng tài khoản mua hàng"
      tools={<NotificationBell />}
      user={{
        name: displayName?.trim() || email.split('@')[0],
        role:
          role === 'admin'
            ? 'Quản trị viên · Mua hàng'
            : role === 'artisan'
              ? 'Nghệ nhân · Mua hàng'
              : 'Khách hàng',
      }}
      nav={
        <>
          {BUYER_TABS.map(({ id, label, icon }) => (
            <Link
              key={id}
              to="/account"
              search={{ tab: id === 'orders' ? undefined : id }}
              className={cx('dash-nav__link', id === tab && 'is-active')}
              aria-current={id === tab ? 'page' : undefined}
              preload={false}
            >
              <DashIcon name={icon} />
              <span>{label}</span>
            </Link>
          ))}
          <Link className="dash-nav__link" to="/cart">
            <DashIcon name="products" />
            <span>Giỏ hàng</span>
          </Link>
          {role !== 'customer' && (
            <Link className="dash-nav__link" to={accountPage(role)}>
              <DashIcon name={role === 'admin' ? 'overview' : 'profile'} />
              <span>
                {role === 'admin' ? 'Về trang quản trị' : 'Về khu xưởng'}
              </span>
            </Link>
          )}
        </>
      }
    >
      <div className="dash-panel">
        <header className="dash-head">
          <h1>{tab === 'account' ? 'Tài khoản' : 'Đơn mua của tôi'}</h1>
        </header>
        {tab === 'account' ? (
          role === 'admin' ? (
            <p>
              Quản lý tài khoản tại{' '}
              <Link to="/admin" search={{ tab: 'accounts' }}>
                trang quản trị tài khoản
              </Link>
              .
            </p>
          ) : (
            <AccountSettings displayName={displayName} email={email} />
          )
        ) : (
          <BuyerOrders />
        )}
      </div>
    </DashShell>
  )
}

function BuyerOrders() {
  const { quotes, drafts, orders } = Route.useLoaderData()
  const { open } = useExplore()
  const role = useSessionRole()
  return (
    <>
      <section
        className="dash-card account-quotes"
        aria-labelledby="account-orders-heading"
      >
        <header className="dash-card__head quotation-card__heading">
          <h2 id="account-orders-heading">Đơn mua lẻ</h2>
          <Link className="dash-btn dash-btn--ghost" to="/products">
            Xem sản phẩm
          </Link>
        </header>
        <FilteredOrderList
          label="Đơn mua lẻ"
          placeholder="Tìm theo mã đơn, sản phẩm hoặc tên xưởng"
          emptyMessage="Chưa có đơn mua lẻ"
          emptyByStatus={{
            bidding: 'Đơn mua lẻ dùng giá niêm yết, không cần chào giá',
          }}
          items={orders}
          statusLabels={RETAIL_STATUS_LABELS}
          statusOf={(order) => RETAIL_ORDER_STATUS[order.status]}
          searchTerms={(order) => [
            order.code,
            order.productName,
            order.workshopName,
          ]}
          renderItem={(order) => <BuyerRetailOrder order={order} />}
        />
      </section>
      <section
        className="dash-card account-quotes"
        aria-labelledby="account-quotes-heading"
      >
        <header className="dash-card__head quotation-card__heading">
          <h2 id="account-quotes-heading">Yêu cầu báo giá của tôi</h2>
          <button
            className="dash-btn dash-btn--primary"
            type="button"
            disabled={!role}
            onClick={() => open({ type: 'quote' })}
          >
            Soạn yêu cầu báo giá
          </button>
        </header>
        {drafts.length > 0 && (
          <div className="quote-drafts">
            <h3 className="quote-drafts__title">
              Bản nháp chưa gửi ({drafts.length})
            </h3>
            {drafts.map((draft) => (
              <BuyerDraft key={draft.id} draft={draft} />
            ))}
          </div>
        )}
        <FilteredOrderList
          label="Yêu cầu báo giá"
          placeholder="Tìm theo mã yêu cầu, loại sản phẩm hoặc tên xưởng"
          emptyMessage="Chưa có yêu cầu báo giá nào được gửi"
          items={quotes}
          statusLabels={QUOTE_STATUS_LABELS}
          statusOf={quoteOrderStatus}
          searchTerms={(quote) => [
            quote.code,
            quote.productType,
            ...(quote.direct?.offers.flatMap((offer) => [
              offer.artisanName,
              offer.workshopName ?? '',
            ]) ?? []),
            ...quote.replies.map((reply) => reply.workshopName),
          ]}
          renderItem={(quote) => <BuyerQuotation quote={quote} />}
        />
      </section>
    </>
  )
}
