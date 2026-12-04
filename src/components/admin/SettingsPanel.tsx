import { useRef, useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { CATALOG_LIMITS, UNKNOWN_BUDGET } from '#/lib/catalog'
import type { Catalog } from '#/lib/catalog'

/** Một dòng trong danh sách; `original` là tên lúc tải trang để nhận ra đổi tên. */
type Row = { key: number; value: string; original: string | null }

function useRows(initial: Array<string>) {
  const next = useRef(initial.length)
  const [rows, setRows] = useState<Array<Row>>(() =>
    initial.map((value, key) => ({ key, value, original: value })),
  )
  return {
    rows,
    setRows,
    add: () =>
      setRows((current) => [
        ...current,
        { key: next.current++, value: '', original: null },
      ]),
  }
}

function ListEditor({
  title,
  hint,
  max,
  rows,
  setRows,
  add,
  locked,
}: {
  title: string
  hint: string
  max: number
  rows: Array<Row>
  setRows: (update: (rows: Array<Row>) => Array<Row>) => void
  add: () => void
  locked?: string
}) {
  const move = (index: number, step: number) =>
    setRows((current) => {
      const target = index + step
      if (target < 0 || target >= current.length) return current
      const copy = [...current]
      ;[copy[index], copy[target]] = [copy[target], copy[index]]
      return copy
    })
  return (
    <fieldset className="settings-list">
      <legend>{title}</legend>
      <p>{hint}</p>
      <ol>
        {rows.map((row, index) => {
          const fixed = row.original !== null && row.original === locked
          return (
            <li key={row.key}>
              <label className="sr-only" htmlFor={`row-${title}-${row.key}`}>
                {title} {index + 1}
              </label>
              <input
                id={`row-${title}-${row.key}`}
                value={row.value}
                maxLength={CATALOG_LIMITS.length}
                readOnly={fixed}
                onChange={(event) => {
                  const value = event.target.value
                  setRows((current) =>
                    current.map((item) =>
                      item.key === row.key ? { ...item, value } : item,
                    ),
                  )
                }}
              />
              {row.original && row.value.trim() !== row.original && (
                <small>Đổi từ “{row.original}”</small>
              )}
              <div className="settings-list__tools">
                <button
                  type="button"
                  aria-label={`Đưa ${row.value || 'dòng này'} lên`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Đưa ${row.value || 'dòng này'} xuống`}
                  disabled={index === rows.length - 1}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Xóa ${row.value || 'dòng này'}`}
                  disabled={fixed}
                  onClick={() =>
                    setRows((current) =>
                      current.filter((item) => item.key !== row.key),
                    )
                  }
                >
                  ×
                </button>
              </div>
            </li>
          )
        })}
      </ol>
      {rows.length < max && (
        <button
          type="button"
          className="dash-btn dash-btn--ghost"
          onClick={add}
        >
          + Thêm dòng
        </button>
      )}
    </fieldset>
  )
}

export function SettingsPanel({ catalog }: { catalog: Catalog }) {
  const hydrated = useHydrated()
  const router = useRouter()
  const types = useRows(catalog.productTypes)
  const budgets = useRows(catalog.budgets)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    text: string
    error?: boolean
  } | null>(null)

  async function save() {
    const clean = (rows: Array<Row>) =>
      rows.map((row) => row.value.trim()).filter(Boolean)
    const renames = Object.fromEntries(
      types.rows
        .filter(
          (row) =>
            row.original !== null &&
            row.value.trim() &&
            row.value.trim() !== row.original,
        )
        .map((row) => [row.original, row.value.trim()]),
    )
    setBusy(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-settings',
          data: {
            productTypes: clean(types.rows),
            budgets: clean(budgets.rows),
            renames,
          },
        }),
      })
      if (response.ok) {
        await router.invalidate()
        setFeedback({ text: 'Đã lưu danh mục' })
      } else {
        setFeedback({
          text: 'Mỗi dòng cần 2–40 ký tự, không trùng nhau và cần ít nhất một loại sản phẩm',
          error: true,
        })
      }
    } catch {
      setFeedback({ text: 'Không thể kết nối. Vui lòng thử lại', error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>Cài đặt danh mục</h1>
          <p>
            Danh mục dùng trong form báo giá, form sản phẩm, hồ sơ xưởng và bộ
            lọc cửa hàng
          </p>
        </div>
        <div className="dash-head__actions">
          <button
            type="button"
            className="dash-btn dash-btn--primary"
            disabled={!hydrated || busy}
            onClick={() => void save()}
          >
            {busy ? 'Đang lưu…' : 'Lưu danh mục'}
          </button>
        </div>
      </header>
      {feedback && (
        <p
          className={feedback.error ? 'form-alert' : 'settings-saved'}
          role={feedback.error ? 'alert' : 'status'}
        >
          {feedback.text}
        </p>
      )}
      <div className="settings-grid">
        <section className="dash-card">
          <ListEditor
            title="Loại sản phẩm"
            hint="Đổi tên một loại sẽ cập nhật luôn sản phẩm và hồ sơ xưởng đang dùng tên cũ. Xóa một loại không xóa sản phẩm; xưởng sẽ được nhắc chọn lại phân loại khi sửa"
            max={CATALOG_LIMITS.types}
            {...types}
          />
        </section>
        <section className="dash-card">
          <ListEditor
            title="Mức ngân sách dự kiến"
            hint={`“${UNKNOWN_BUDGET}” luôn có để khách bỏ trống ngân sách. Yêu cầu đã gửi giữ nguyên mức đã chọn`}
            max={CATALOG_LIMITS.budgets}
            locked={UNKNOWN_BUDGET}
            {...budgets}
          />
        </section>
      </div>
    </div>
  )
}
