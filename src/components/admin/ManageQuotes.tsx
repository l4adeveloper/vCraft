import { callApi, redirectIfSignedOut } from '#/lib/api'
import { useState } from 'react'
import {
  Link,
  useHydrated,
  useRouter,
  getRouteApi,
} from '@tanstack/react-router'
import { QuoteAllocationEditor } from '#/components/admin/QuoteAllocationEditor'
import { QuoteReplies } from '#/components/artisan/QuoteReplies'
import { getProduct } from '#/data'
import { QUOTE_STATUSES } from '#/data/types'
import { formatDate, formatNumber } from '#/lib/format'
import { vietnamCalendarDate } from '#/lib/quote'
import { QUOTATION_STATES } from '#/lib/quotation'
import type { AdminQuote, QuoteStatus } from '#/data/types'
import type { QuoteReply } from '#/lib/artisan'
import type { DirectQuote } from '#/lib/quotation'
import type { FormEvent } from 'react'

/** Tab Yêu cầu báo giá của khu quản trị: danh sách, chi tiết và chỉnh phân bổ. */
const route = getRouteApi('/admin')

type DashboardQuote = AdminQuote & {
  replies: Array<QuoteReply>
  productName: string | null
  direct: DirectQuote | null
}
type DashboardWorkshops = Array<{ id: string; name: string; active: boolean }>

export function ManageQuotes() {
  const { quotes: list, workshops } = route.useLoaderData()
  const { quotes, total, page, pages } = list
  const search = route.useSearch()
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
      const response = await callApi('/api/quotes', {
        method: 'PATCH',
        body: { id: quote.id, version: quote.version, status, allocations },
      })
      if (redirectIfSignedOut(response)) return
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
