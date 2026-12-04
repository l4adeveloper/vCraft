import { useState } from 'react'
import { Link, useHydrated, useRouter } from '@tanstack/react-router'
import { formatNumber, formatPrice } from '#/lib/format'
import { thumbUrl } from '#/lib/images'
import { MAX_MODERATION_NOTE } from '#/lib/moderation'
import type { ModerationQueue } from '#/lib/moderation'
import type { ReactNode } from 'react'

type Target = { kind: 'product' | 'workshop'; id: string; name: string }

async function moderate(data: Record<string, unknown>) {
  const response = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'moderate', data }),
  })
  return response.status
}

export function ModerationPanel({
  queue,
  query,
}: {
  queue: ModerationQueue
  query: string
}) {
  const waiting = queue.resubmitted.products + queue.resubmitted.workshops
  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>Kiểm duyệt nội dung</h1>
          <p>
            {waiting
              ? `${formatNumber(waiting)} mục xưởng đã sửa, chờ xem lại`
              : 'Ẩn sản phẩm hoặc xưởng vi phạm kèm lý do; xưởng sửa rồi gửi lại để bạn xem lại'}
          </p>
        </div>
      </header>

      <section className="dash-card">
        <form className="accounts-filter" method="get" action="/admin">
          <input type="hidden" name="tab" value="moderation" />
          <label className="accounts-filter__search">
            <span className="sr-only">Tìm sản phẩm hoặc xưởng</span>
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Tìm theo tên sản phẩm, tên xưởng hoặc email"
              autoComplete="off"
            />
          </label>
          <button type="submit" className="dash-btn dash-btn--ghost">
            Tìm
          </button>
          {query && (
            <Link
              to="/admin"
              search={{ tab: 'moderation' }}
              preload={false}
              className="accounts-filter__clear"
            >
              Bỏ tìm
            </Link>
          )}
        </form>
      </section>

      <section className="dash-card" aria-labelledby="moderation-products">
        <header className="dash-card__head">
          <h2 id="moderation-products">Sản phẩm</h2>
          <p>
            Mục chờ xem lại và đang bị ẩn lên đầu, sau đó là sản phẩm mới đăng
          </p>
        </header>
        {queue.products.length ? (
          <ul className="moderation-list">
            {queue.products.map((product) => (
              <ModerationRow
                key={product.id}
                target={{ kind: 'product', id: product.id, name: product.name }}
                note={product.moderationNote}
                resubmitted={product.resubmitted}
                media={
                  <img
                    src={thumbUrl(product.photoUrl)}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                }
                meta={[
                  product.workshopName,
                  formatPrice(product.price),
                  product.productType ?? 'Chưa phân loại',
                  product.hidden ? 'Xưởng đang tạm ẩn' : null,
                ]}
                href={`/products/${product.id}`}
              />
            ))}
          </ul>
        ) : (
          <p className="dash-empty">Không có sản phẩm nào khớp</p>
        )}
      </section>

      <section className="dash-card" aria-labelledby="moderation-workshops">
        <header className="dash-card__head">
          <h2 id="moderation-workshops">Xưởng</h2>
          <p>
            Ẩn xưởng thì xưởng và mọi sản phẩm của xưởng rời trang công khai
          </p>
        </header>
        {queue.workshops.length ? (
          <ul className="moderation-list">
            {queue.workshops.map((workshop) => (
              <ModerationRow
                key={workshop.id}
                target={{
                  kind: 'workshop',
                  id: workshop.id,
                  name: workshop.name,
                }}
                note={workshop.moderationNote}
                resubmitted={workshop.resubmitted}
                meta={[
                  workshop.email,
                  `${formatNumber(workshop.products)} sản phẩm`,
                ]}
                href={`/products?workshop=${workshop.id}`}
              />
            ))}
          </ul>
        ) : (
          <p className="dash-empty">Không có xưởng nào khớp</p>
        )}
      </section>
    </div>
  )
}

function ModerationRow({
  target,
  note,
  resubmitted,
  media,
  meta,
  href,
}: {
  target: Target
  note: string | null
  resubmitted: boolean
  media?: ReactNode
  meta: Array<string | null>
  href: string
}) {
  const hydrated = useHydrated()
  const router = useRouter()
  const [composing, setComposing] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(hide: boolean) {
    setBusy(true)
    setError('')
    try {
      const status = await moderate({
        kind: target.kind,
        id: target.id,
        hide,
        note: hide ? reason : null,
      })
      if (status === 200) {
        setComposing(false)
        setReason('')
        await router.invalidate()
      } else {
        setError(
          status === 400
            ? 'Nhập lý do từ 3 ký tự để xưởng biết cần sửa gì'
            : 'Chưa lưu được. Tải lại trang và thử lại',
        )
      }
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại')
    } finally {
      setBusy(false)
    }
  }

  const status = note
    ? resubmitted
      ? { label: 'Chờ xem lại', tone: 'pending' }
      : { label: 'Đang bị ẩn', tone: 'locked' }
    : { label: 'Đang hiện', tone: 'active' }

  return (
    <li className="moderation-row">
      {media && <div className="moderation-row__media">{media}</div>}
      <div className="moderation-row__main">
        <h3>
          <a href={href} target="_blank" rel="noreferrer">
            {target.name}
          </a>
        </h3>
        <p>{meta.filter(Boolean).join(' · ')}</p>
        {note && <p className="moderation-row__note">Lý do đã gửi: {note}</p>}
      </div>
      <span className={`account-chip account-chip--${status.tone}`}>
        {status.label}
      </span>
      <div className="moderation-row__actions">
        {note && (
          <button
            type="button"
            className="dash-btn dash-btn--ghost"
            disabled={!hydrated || busy}
            onClick={() => void submit(false)}
          >
            {resubmitted ? 'Duyệt bản sửa, bỏ ẩn' : 'Bỏ ẩn'}
          </button>
        )}
        <button
          type="button"
          className="dash-btn dash-btn--ghost account-btn--danger"
          disabled={!hydrated || busy}
          aria-expanded={composing}
          onClick={() => setComposing((value) => !value)}
        >
          {note ? (resubmitted ? 'Chưa đạt, ẩn tiếp' : 'Đổi lý do') : 'Ẩn'}
        </button>
      </div>
      {composing && (
        <form
          className="moderation-row__form"
          onSubmit={(event) => {
            event.preventDefault()
            void submit(true)
          }}
        >
          <label>
            Lý do gửi cho xưởng
            <textarea
              rows={2}
              maxLength={MAX_MODERATION_NOTE}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ví dụ: Ảnh không phải sản phẩm của xưởng; dùng ảnh tự chụp"
              required
            />
          </label>
          <button
            type="submit"
            className="dash-btn dash-btn--primary"
            disabled={busy}
          >
            {busy ? 'Đang lưu…' : 'Ẩn và gửi lý do'}
          </button>
        </form>
      )}
      {error && (
        <p className="form-alert moderation-row__error" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}
