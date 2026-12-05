import { useState } from 'react'
import { normalizeSearch } from '#/lib/format'
import type { ReactNode } from 'react'

const PAGE_SIZE = 5

export function FilteredOrderList<TItem extends { id: string }>({
  label,
  placeholder,
  emptyMessage,
  emptyByStatus,
  items,
  statusLabels,
  statusOf,
  searchTerms,
  renderItem,
  focusItemId,
}: {
  label: string
  placeholder: string
  emptyMessage: string
  emptyByStatus?: Partial<Record<string, string>>
  items: Array<TItem>
  statusLabels: Record<string, string>
  statusOf: (item: TItem) => string
  searchTerms: (item: TItem) => Array<string>
  renderItem: (item: TItem) => ReactNode
  focusItemId?: string
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [requestedPage, setRequestedPage] = useState<number>()
  const query = normalizeSearch(search)
  const matching = items.filter(
    (item) =>
      (!status || statusOf(item) === status) &&
      (!query ||
        searchTerms(item).some((term) =>
          normalizeSearch(term).includes(query),
        )),
  )
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE))
  const focusIndex = focusItemId
    ? matching.findIndex((item) => item.id === focusItemId)
    : -1
  const firstPage = focusIndex < 0 ? 1 : Math.floor(focusIndex / PAGE_SIZE) + 1
  const page = Math.min(requestedPage ?? firstPage, pageCount)
  const pageItems = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const searchLabel = `Tìm ${label.toLowerCase()}`

  return (
    <>
      <div
        className="account-order-filters"
        role="search"
        aria-label={searchLabel}
      >
        <label className="field account-order-filters__search">
          <span className="sr-only">{searchLabel}</span>
          <input
            type="search"
            placeholder={placeholder}
            autoComplete="off"
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value)
              setRequestedPage(1)
            }}
          />
        </label>
        <label className="field">
          <span className="sr-only">Trạng thái</span>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.currentTarget.value)
              setRequestedPage(1)
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(statusLabels).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pageItems.length ? (
        <ul className="admin-quotes account-order-list">
          {pageItems.map((item) => (
            <li key={item.id}>{renderItem(item)}</li>
          ))}
        </ul>
      ) : (
        <p className="account-order-empty" role="status">
          {emptyByStatus?.[status] ??
            (query || status ? 'Không có kết quả phù hợp' : emptyMessage)}
        </p>
      )}
      {pageCount > 1 && (
        <nav
          className="admin-pages order-list-pages"
          aria-label={`Phân trang ${label.toLowerCase()}`}
        >
          <button
            type="button"
            className="dash-btn dash-btn--ghost"
            disabled={page === 1}
            onClick={() => setRequestedPage(page - 1)}
          >
            Trang trước
          </button>
          <span role="status">
            Trang {page}/{pageCount}
          </span>
          <button
            type="button"
            className="dash-btn dash-btn--ghost"
            disabled={page === pageCount}
            onClick={() => setRequestedPage(page + 1)}
          >
            Trang sau
          </button>
        </nav>
      )}
    </>
  )
}
