import { useState } from 'react'
import {
  Link,
  createFileRoute,
  redirect,
  useHydrated,
  useRouter,
} from '@tanstack/react-router'
import { AccountsPanel } from '#/components/admin/AccountsPanel'
import { QuoteAllocationEditor } from '#/components/admin/QuoteAllocationEditor'
import { AdminShell } from '#/components/admin/AdminShell'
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
import { QuoteReplies } from '#/components/artisan/QuoteReplies'
import { getProduct } from '#/data'
import { QUOTE_STATUSES } from '#/data/types'
import { ACCOUNT_ROLES, ACCOUNT_STATES } from '#/lib/account-admin'
import { ADMIN_TABS, DEFAULT_RANGE, isStatRange } from '#/lib/admin-stats'
import { formatDate, formatNumber } from '#/lib/format'
import { vietnamCalendarDate } from '#/lib/quote'
import { QUOTATION_STATES } from '#/lib/quotation'
import { getAdminDashboard } from '#/server/admin'
import type { AdminQuote, QuoteStatus } from '#/data/types'
import type { AccountState } from '#/lib/account-admin'
import type { AccountRole } from '#/lib/account'
import type { AdminTab, StatRange } from '#/lib/admin-stats'
import type { QuoteReply } from '#/lib/artisan'
import type { DirectQuote } from '#/lib/quotation'
import type { FormEvent, ReactNode } from 'react'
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

type DashboardQuote = AdminQuote & {
  replies: Array<QuoteReply>
  productName: string | null
  direct: DirectQuote | null
}
type DashboardWorkshops = Array<{ id: string; name: string; active: boolean }>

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
        <Panel
          title="Hộ gia đình"
          subtitle={`${formatNumber(registrations.length)} hồ sơ · ${formatNumber(pending)} chờ duyệt`}
        >
          <ArtisanRegistrations registrations={registrations} />
        </Panel>
      )}
      {tab === 'notices' && (
        <Panel
          title="Tin cộng đồng"
          subtitle={`${formatNumber(notices.length - drafts)} tin đã đăng · ${formatNumber(drafts)} bản nháp`}
        >
          <ManageNotices notices={notices} compose={search.compose} />
        </Panel>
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

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </header>
      <div className="dash-card dash-card--flush">{children}</div>
    </div>
  )
}

function ManageQuotes() {
  const { quotes: list, workshops } = Route.useLoaderData()
  const { quotes, total, page, pages } = list
  const search = Route.useSearch()
  const query = search.q ?? ''
  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>Yêu cầu báo giá</h1>
          <p>
            {query
              ? `${formatNumber(total)} kết quả cho “${query}”`
              : `${formatNumber(total)} yêu cầu`}
          </p>
        </div>
        {query && (
          <div className="dash-head__actions">
            <Link
              className="dash-btn dash-btn--ghost"
              to="/admin"
              search={{ tab: 'quotes' }}
              preload={false}
            >
              Xóa tìm kiếm
            </Link>
          </div>
        )}
      </header>
      <section
        className="dash-card dash-card--flush"
        aria-label="Danh sách yêu cầu"
      >
        {quotes.length ? (
          <div className="admin-quotes">
            {quotes.map((quote) => (
              <QuoteDetails
                key={quote.id}
                quote={quote}
                workshops={workshops}
                open={quotes.length === 1 && Boolean(query)}
              />
            ))}
          </div>
        ) : (
          <p className="dash-empty">
            {query
              ? 'Không tìm thấy yêu cầu nào khớp. Thử tên khách, email hoặc mã yêu cầu đầy đủ'
              : 'Chưa có yêu cầu báo giá'}
          </p>
        )}
        {pages > 1 && (
          <nav className="admin-pages" aria-label="Phân trang yêu cầu">
            {page > 1 && (
              <Link
                to="/admin"
                search={{ tab: 'quotes', page: page - 1, q: search.q }}
                preload={false}
              >
                Trang trước
              </Link>
            )}
            <span>
              Trang {page}/{pages}
            </span>
            {page < pages && (
              <Link
                to="/admin"
                search={{ tab: 'quotes', page: page + 1, q: search.q }}
                preload={false}
              >
                Trang sau
              </Link>
            )}
          </nav>
        )}
      </section>
    </div>
  )
}

function QuoteDetails({
  quote,
  workshops,
  open,
}: {
  quote: DashboardQuote
  workshops: DashboardWorkshops
  open?: boolean
}) {
  const product = quote.productId ? getProduct(quote.productId) : undefined
  const productName = quote.productName ?? product?.name
  const assigned = quote.allocations.reduce(
    (total, item) => total + item.quantity,
    0,
  )
  return (
    <details className="admin-quote" open={open}>
      <summary>
        <span>
          <strong>
            {formatNumber(quote.quantity)} × {quote.productType}
          </strong>
          <span>
            {quote.name} · Hạn giao {formatDate(quote.deadline)}
          </span>
        </span>
        <span className={`admin-status admin-status--${quote.status}`}>
          {quote.direct
            ? QUOTATION_STATES[quote.direct.state]
            : QUOTE_STATUSES[quote.status]}
        </span>
      </summary>
      <div className="admin-quote__body">
        <dl className="admin-facts">
          <div>
            <dt>Mã yêu cầu</dt>
            <dd>{quote.code}</dd>
          </div>
          <div>
            <dt>Ngày tiếp nhận</dt>
            <dd>
              {formatDate(vietnamCalendarDate(new Date(quote.createdAt)))}
            </dd>
          </div>
          <div>
            <dt>Ngân sách</dt>
            <dd>{quote.budget}</dd>
          </div>
          <div>
            <dt>{quote.direct ? 'Nghệ nhân nhận yêu cầu' : 'Đã phân bổ'}</dt>
            <dd>
              {quote.direct
                ? formatNumber(quote.direct.sentCount)
                : `${formatNumber(assigned)} / ${formatNumber(quote.quantity)}`}
            </dd>
          </div>
          <div>
            <dt>Liên hệ</dt>
            <dd>
              {quote.name}
              {quote.organization && ` · ${quote.organization}`}
              <br />
              <a
                href={`mailto:${encodeURIComponent(quote.email).replace('%40', '@')}`}
              >
                {quote.email}
              </a>
              <br />
              <a href={`tel:${quote.phone.replace(/[\s.-]/g, '')}`}>
                {quote.phone}
              </a>
            </dd>
          </div>
          {productName && (
            <div>
              <dt>Sản phẩm tham khảo</dt>
              <dd>{productName}</dd>
            </div>
          )}
          {quote.customization && (
            <div className="admin-facts__wide">
              <dt>Yêu cầu riêng</dt>
              <dd>{quote.customization}</dd>
            </div>
          )}
        </dl>
        {quote.direct ? (
          <QuoteAllocationEditor
            key={quote.id}
            id={quote.id}
            quantity={quote.quantity}
            direct={quote.direct}
          />
        ) : (
          <>
            <QuoteReplies replies={quote.replies} />
            <QuoteEditor
              key={quote.version}
              quote={quote}
              workshops={workshops}
            />
          </>
        )}
      </div>
    </details>
  )
}

function QuoteEditor({
  quote,
  workshops,
}: {
  quote: DashboardQuote
  workshops: DashboardWorkshops
}) {
  const hydrated = useHydrated()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const assigned = new Map(
    quote.allocations.map(({ workshopId, quantity }) => [workshopId, quantity]),
  )
  const availableWorkshops = workshops.filter(
    ({ id, active }) => active || assigned.has(id),
  )

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const status = data.get('status') as QuoteStatus
    const allocations = availableWorkshops.flatMap((workshop) => {
      const quantity = Number(data.get(workshop.id))
      return quantity > 0 ? [{ workshopId: workshop.id, quantity }] : []
    })
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/quotes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: quote.id,
          version: quote.version,
          status,
          allocations,
        }),
      })
      if (response.status === 401) {
        window.location.replace('/login')
        return
      }
      if (response.ok) {
        await router.invalidate()
      } else if (response.status === 422) {
        setError('Tổng số lượng phân bổ vượt quá số lượng yêu cầu')
      } else if (response.status === 409) {
        setConflict(true)
        setError(
          'Yêu cầu đã được cập nhật ở nơi khác. Tải dữ liệu mới trước khi lưu lại',
        )
      } else {
        setError('Chưa lưu được thay đổi. Vui lòng thử lại')
      }
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="admin-editor" method="post" onSubmit={save}>
      <fieldset disabled={!hydrated || busy}>
        <div className="field admin-editor__status">
          <label htmlFor={`${quote.id}-status`}>Trạng thái</label>
          <select
            id={`${quote.id}-status`}
            name="status"
            defaultValue={quote.status}
          >
            {Object.entries(QUOTE_STATUSES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <fieldset className="admin-workshops">
          <legend>Phân bổ số lượng theo xưởng</legend>
          <div className="admin-workshops__grid">
            {availableWorkshops.map((workshop) => (
              <div className="field" key={workshop.id}>
                <label htmlFor={`${quote.id}-${workshop.id}`}>
                  {workshop.name}
                  {!workshop.active && ' · Chưa được duyệt'}
                </label>
                <input
                  id={`${quote.id}-${workshop.id}`}
                  name={workshop.id}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={
                    workshop.active ? quote.quantity : assigned.get(workshop.id)
                  }
                  step={1}
                  defaultValue={assigned.get(workshop.id) ?? 0}
                />
              </div>
            ))}
          </div>
        </fieldset>
        {error && (
          <p className="form-alert" role="alert">
            {error}
          </p>
        )}
        {conflict ? (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => window.location.reload()}
          >
            Tải lại yêu cầu
          </button>
        ) : (
          <button type="submit" className="btn btn--primary btn--small">
            {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        )}
      </fieldset>
    </form>
  )
}
