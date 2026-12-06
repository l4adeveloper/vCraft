import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { DashIcon, DashShell, NavBadge } from '#/components/admin/AdminShell'
import { ArtisanOverview } from '#/components/artisan/ArtisanOverview'
import { NotificationBell } from '#/components/notifications/NotificationBell'
import { QuoteReplies } from '#/components/artisan/QuoteReplies'
import { FilteredOrderList } from '#/components/orders/FilteredOrderList'
import { ArtisanRetailOrder } from '#/components/orders/RetailOrderCards'
import { ArtisanQuotation } from '#/components/quotation/QuotationCards'
import {
  AccountSettings,
  BatchForm,
  ProductForm,
  ProfileForm,
  ReplyForm,
} from '#/components/artisan/WorkspaceForms'
import { BatchQr } from '#/components/batch/BatchQr'
import { QUOTE_STATUSES } from '#/data/types'
import { accountPage } from '#/lib/account'
import { NOTICE_CATEGORIES } from '#/lib/community'
import { DEFAULT_RANGE, isStatRange } from '#/lib/admin-stats'
import { ARTISAN_TABS } from '#/lib/artisan-stats'
import { cx, formatDate, formatNumber, formatPrice } from '#/lib/format'
import { QUOTATION_STATES, canBid } from '#/lib/quotation'
import { RETAIL_STATUSES, stockQuantityLabel } from '#/lib/retail'
import { getArtisanDashboard } from '#/server/artisan'
import { STOCK_STATUSES } from '#/lib/artisan'
import type { ArtisanProduct, ArtisanQuote } from '#/lib/artisan'
import type { ArtisanTab } from '#/lib/artisan-stats'
import type { StatRange } from '#/lib/admin-stats'
import type { ReactNode } from 'react'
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

const WHOLESALE_STATUSES = {
  accepted: QUOTATION_STATES.accepted,
  'in-production': QUOTATION_STATES['in-production'],
  delivered: QUOTATION_STATES.delivered,
}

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
        <Panel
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

function Panel({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <div className="dash-head__actions">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

function ArtisanTabContent({ tab, name }: { tab: ArtisanTab; name: string }) {
  const {
    account,
    profile,
    products,
    batches,
    quotes,
    invitations,
    stats,
    notices,
    retailOrders,
  } = Route.useLoaderData()
  const { order: focusedOrderId } = Route.useSearch()
  const batchById = new Map(batches.map((batch) => [batch.id, batch]))

  switch (tab) {
    case 'overview':
      return stats ? (
        <ArtisanOverview
          stats={stats}
          name={name}
          notices={
            notices.length ? (
              <ul className="artisan-notices">
                {notices.map((notice) => (
                  <li key={notice.id}>
                    <p className="artisan-notices__meta">
                      {NOTICE_CATEGORIES[notice.category]}
                      {notice.audience === 'artisans' && ' · Gửi riêng các hộ'}
                      {notice.publishedAt &&
                        ` · ${formatDate(notice.publishedAt)}`}
                    </p>
                    <strong>{notice.title}</strong>
                    <p>{notice.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dash-empty">Chưa có tin mới</p>
            )
          }
        />
      ) : null

    case 'account':
      return (
        <Panel title="Tài khoản">
          <AccountSettings
            displayName={account.displayName}
            email={account.email}
          />
        </Panel>
      )

    case 'quotes': {
      const open = invitations.filter(
        (quote) => !quote.hidden && !quote.selected,
      )
      const hidden = invitations.filter((quote) => quote.hidden)
      return (
        <Panel
          title="Yêu cầu báo giá"
          subtitle="Xem yêu cầu khách gửi đến xưởng và chào giá kèm ngày hoàn thành"
        >
          <section className="dash-card artisan-tab">
            {open.length || quotes.length ? (
              <div className="admin-quotes">
                {open.map((quote) => (
                  <ArtisanQuotation key={quote.id} quote={quote} />
                ))}
                {quotes.map((quote) => (
                  <AssignedQuote key={quote.id} quote={quote} />
                ))}
              </div>
            ) : (
              <p className="dash-empty">Chưa có yêu cầu báo giá mới</p>
            )}
            {hidden.length > 0 && (
              <details className="admin-quote artisan-tab__more">
                <summary>
                  <span>
                    <strong>Yêu cầu đã ẩn ({hidden.length})</strong>
                  </span>
                </summary>
                <div className="admin-quote__body admin-quotes">
                  {hidden.map((quote) => (
                    <ArtisanQuotation key={quote.id} quote={quote} />
                  ))}
                </div>
              </details>
            )}
          </section>
        </Panel>
      )
    }

    case 'orders': {
      const orders = invitations.filter((quote) => quote.selected)
      return (
        <Panel
          title="Đơn hàng"
          subtitle="Đơn mua lẻ ở giá niêm yết và đơn sỉ khách đã chọn xưởng. Cập nhật tiến độ để khách theo dõi đơn đang làm đến đâu"
          actions={
            <a className="dash-btn dash-btn--ghost" href="/api/artisan-orders">
              Tải CSV đơn hàng
            </a>
          }
        >
          <section
            className="dash-card artisan-tab"
            aria-labelledby="retail-orders-title"
          >
            <header className="dash-card__head">
              <h2 id="retail-orders-title">Đơn mua lẻ</h2>
              <p>
                Khách đặt ở giá niêm yết. Xác nhận ngày giao hoặc từ chối kèm lý
                do; khách thanh toán khi nhận hàng
              </p>
            </header>
            <FilteredOrderList
              label="Đơn mua lẻ"
              placeholder="Tìm theo mã đơn, sản phẩm hoặc người nhận"
              emptyMessage="Chưa có đơn mua lẻ"
              items={retailOrders}
              statusLabels={RETAIL_STATUSES}
              statusOf={(order) => order.status}
              searchTerms={(order) => [
                order.code,
                order.productName,
                order.contact.name,
              ]}
              renderItem={(order) => <ArtisanRetailOrder order={order} />}
            />
          </section>
          <section
            className="dash-card artisan-tab"
            aria-labelledby="wholesale-orders-title"
          >
            <header className="dash-card__head">
              <h2 id="wholesale-orders-title">Đơn sỉ</h2>
              <p>Đơn từ yêu cầu báo giá mà khách đã chọn chào giá của xưởng</p>
            </header>
            <FilteredOrderList
              key={focusedOrderId}
              label="Đơn sỉ"
              placeholder="Tìm theo mã yêu cầu, sản phẩm hoặc loại sản phẩm"
              emptyMessage="Chưa có đơn sỉ"
              items={orders}
              statusLabels={WHOLESALE_STATUSES}
              statusOf={(quote) => quote.state}
              searchTerms={(quote) => [
                quote.code,
                quote.productName ?? '',
                quote.productType,
              ]}
              focusItemId={focusedOrderId}
              renderItem={(quote) => (
                <div id={`order-${quote.id}`}>
                  <ArtisanQuotation quote={quote} />
                </div>
              )}
            />
          </section>
        </Panel>
      )
    }

    case 'products':
      return (
        <Panel
          title="Sản phẩm"
          subtitle={`${formatNumber(products.length)} sản phẩm đã đăng`}
        >
          <section className="dash-card artisan-tab">
            {products.length > 0 && (
              <div className="admin-quotes">
                {products.map((product) => (
                  <details className="admin-quote" key={product.id}>
                    <summary>
                      <span>
                        <strong>{product.name}</strong>
                        <span>
                          {formatPrice(product.price)}
                          {product.productType && ` · ${product.productType}`}
                          {batchById.has(product.batchId) &&
                            ` · Lô ${batchById.get(product.batchId)?.code}`}
                        </span>
                        <span>
                          {product.stockStatus === 'made-to-order'
                            ? 'Nhận làm theo đơn'
                            : `Sẵn có: ${stockQuantityLabel(product)}`}
                        </span>
                      </span>
                      <ProductStatus product={product} />
                    </summary>
                    <div className="admin-quote__body">
                      <p>
                        <Link to="/products/$id" params={{ id: product.id }}>
                          Xem trang sản phẩm
                        </Link>
                      </p>
                      <ProductForm product={product} batches={batches} />
                    </div>
                  </details>
                ))}
              </div>
            )}
            {!profile ? (
              <p className="notice">
                Lưu{' '}
                <Link to="/artisan" search={{ tab: 'profile' }}>
                  hồ sơ xưởng
                </Link>{' '}
                để đăng sản phẩm
              </p>
            ) : batches.length === 0 ? (
              <p className="notice">
                Tạo một{' '}
                <Link to="/artisan" search={{ tab: 'batches' }}>
                  lô sản xuất
                </Link>{' '}
                trước khi đăng sản phẩm. Sản phẩm dùng nhật ký và mã QR của lô
              </p>
            ) : (
              <details
                className="admin-quote artisan-tab__more"
                open={products.length === 0}
              >
                <summary>
                  <span>
                    <strong>Đăng sản phẩm mới</strong>
                  </span>
                </summary>
                <div className="admin-quote__body">
                  <ProductForm batches={batches} />
                </div>
              </details>
            )}
          </section>
        </Panel>
      )

    case 'batches':
      return (
        <Panel
          title="Lô sản xuất"
          subtitle="Ghi nhật ký từng lô kèm ảnh minh chứng. Mỗi lô có một mã QR dán lên sản phẩm; khách quét để xem toàn bộ quá trình làm ra lô đó"
        >
          <section className="dash-card artisan-tab">
            {batches.length > 0 && (
              <div className="admin-quotes">
                {batches.map((batch) => (
                  <details className="admin-quote" key={batch.id}>
                    <summary>
                      <span>
                        <strong>{batch.name}</strong>
                        <span>
                          {batch.code} · {formatNumber(batch.journal.length)}{' '}
                          mốc · {formatNumber(batch.productCount)} sản phẩm
                        </span>
                      </span>
                    </summary>
                    <div className="admin-quote__body batch-editor">
                      <BatchQr
                        code={batch.code}
                        url={batch.url}
                        qrSvg={batch.qrSvg}
                        name={batch.name}
                        tools
                      />
                      <BatchForm batch={batch} />
                    </div>
                  </details>
                ))}
              </div>
            )}
            {profile ? (
              <details
                className="admin-quote artisan-tab__more"
                open={batches.length === 0}
              >
                <summary>
                  <span>
                    <strong>Tạo lô sản xuất mới</strong>
                  </span>
                </summary>
                <div className="admin-quote__body">
                  <BatchForm />
                </div>
              </details>
            ) : (
              <p className="notice">
                Lưu{' '}
                <Link to="/artisan" search={{ tab: 'profile' }}>
                  hồ sơ xưởng
                </Link>{' '}
                để tạo lô sản xuất
              </p>
            )}
          </section>
        </Panel>
      )

    case 'profile':
      return (
        <Panel
          title="Hồ sơ xưởng"
          subtitle="Thông tin xưởng hiển thị cùng sản phẩm, trên bản đồ làng nghề và dùng để gửi đúng yêu cầu báo giá"
        >
          <section className="dash-card artisan-tab">
            <ProfileForm profile={profile} />
          </section>
        </Panel>
      )
  }
}

/** Trạng thái hiển thị của sản phẩm trong khu làm việc, theo thứ tự ưu tiên. */
function ProductStatus({ product }: { product: ArtisanProduct }) {
  const [label, tone] = product.moderationNote
    ? [product.resubmitted ? 'Chờ duyệt lại' : 'Bị Ban quản lý ẩn', 'rejected']
    : product.hidden
      ? ['Đang tạm ẩn', '']
      : !product.productType
        ? ['Thiếu phân loại', 'rejected']
        : product.stockStatus === 'out-of-stock' ||
            (product.stockStatus === 'in-stock' && product.stockQuantity === 0)
          ? [STOCK_STATUSES['out-of-stock'], '']
          : ['Đang hiện', 'completed']
  return (
    <span className={cx('admin-status', tone && `admin-status--${tone}`)}>
      {label}
    </span>
  )
}

function AssignedQuote({ quote }: { quote: ArtisanQuote }) {
  return (
    <details className="admin-quote">
      <summary>
        <span>
          <strong>{quote.productName ?? quote.productType}</strong>
          <span>
            {formatNumber(quote.allocatedQuantity)} sản phẩm được phân bổ · Hạn
            giao {formatDate(quote.deadline)}
          </span>
        </span>
        <span className={`admin-status admin-status--${quote.status}`}>
          {quote.status === 'completed'
            ? QUOTE_STATUSES.completed
            : quote.reply
              ? 'Đã phản hồi'
              : 'Chờ phản hồi'}
        </span>
      </summary>
      <div className="admin-quote__body">
        <dl className="admin-facts">
          <div>
            <dt>Mã yêu cầu</dt>
            <dd>{quote.code}</dd>
          </div>
          <div>
            <dt>Tổng số lượng khách cần</dt>
            <dd>{formatNumber(quote.quantity)}</dd>
          </div>
          <div>
            <dt>Ngân sách dự kiến</dt>
            <dd>{quote.budget}</dd>
          </div>
          {quote.customization && (
            <div className="admin-facts__wide">
              <dt>Yêu cầu riêng</dt>
              <dd>{quote.customization}</dd>
            </div>
          )}
        </dl>
        {quote.reply && <QuoteReplies replies={[quote.reply]} />}
        {quote.status !== 'completed' && <ReplyForm quote={quote} />}
      </div>
    </details>
  )
}
