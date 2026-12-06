import { useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import {
  ProgressForm,
  ProgressTimeline,
} from '#/components/quotation/OrderProgress'
import {
  cx,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPrice,
} from '#/lib/format'
import { thumbUrl } from '#/lib/images'
import { isoDate } from '#/lib/quote'
import { RETAIL_STATUSES } from '#/lib/retail'
import type { RetailAction, RetailOrder, RetailStatus } from '#/lib/retail'
import type { ReactNode } from 'react'

const TONES: Record<RetailStatus, string> = {
  placed: 'pending',
  confirmed: 'in-progress',
  'in-production': 'in-progress',
  delivered: 'completed',
  declined: 'rejected',
  cancelled: 'rejected',
}

function useRetailAction() {
  const hydrated = useHydrated()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  /** Gửi thao tác; trả về `true` khi máy chủ đã lưu. */
  async function send(action: RetailAction) {
    if (busy) return false
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      })
      if (response.status === 401) {
        window.location.replace('/login')
      } else if (response.ok) {
        await router.invalidate()
        return true
      } else if (response.status === 409 || response.status === 404) {
        await router.invalidate()
        setError('Đơn đã thay đổi. Kiểm tra trạng thái mới nhất')
      } else {
        setError('Chưa lưu được. Kiểm tra thông tin rồi thử lại')
      }
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại')
    } finally {
      setBusy(false)
    }
    return false
  }

  return { send, disabled: !hydrated || busy, error }
}

function OrderHeader({
  order,
  children,
}: {
  order: RetailOrder
  children?: ReactNode
}) {
  return (
    <>
      <header className="quotation-card__heading retail-card__heading">
        <img
          src={thumbUrl(order.photoUrl)}
          alt=""
          referrerPolicy="no-referrer"
        />
        <div>
          <h3>
            {formatNumber(order.quantity)} × {order.productName}
          </h3>
          {order.variantName && <p>Bộ / phiên bản: {order.variantName}</p>}
          <p>
            {formatPrice(order.unitPrice)} /{' '}
            {order.variantName ? 'bộ hoặc phiên bản' : 'sản phẩm'} · Tổng{' '}
            <strong>{formatPrice(order.unitPrice * order.quantity)}</strong>
          </p>
        </div>
        <span
          className={cx('admin-status', `admin-status--${TONES[order.status]}`)}
        >
          {RETAIL_STATUSES[order.status]}
        </span>
      </header>
      <p className="quotation-card__meta">
        <strong>{order.code}</strong> · Mua lẻ · đặt lúc{' '}
        {formatDateTime(order.createdAt)}
        {order.checkoutId && (
          <> · Giỏ GH-{order.checkoutId.slice(0, 8).toUpperCase()}</>
        )}
        {children}
      </p>
      {order.completionDate && order.status !== 'declined' && (
        <p className="quotation-award">
          {order.status === 'delivered' ? 'Hẹn giao' : 'Dự kiến giao'} ngày{' '}
          {formatDate(order.completionDate)}
        </p>
      )}
      {order.declineReason && (
        <p className="form-alert">Xưởng từ chối: {order.declineReason}</p>
      )}
    </>
  )
}

const ACTIVE: Array<RetailStatus> = ['confirmed', 'in-production', 'delivered']

/** Đơn mua lẻ trong trang tài khoản của khách. */
export function BuyerRetailOrder({ order }: { order: RetailOrder }) {
  const { send, disabled, error } = useRetailAction()
  return (
    <article className="quotation-card retail-card">
      <OrderHeader order={order}> · {order.workshopName}</OrderHeader>
      {order.status === 'placed' && (
        <p className="retail-card__wait">
          Xưởng chưa xác nhận. Bạn có thể hủy đơn cho đến khi xưởng xác nhận.{' '}
          <button
            type="button"
            className="text-button"
            disabled={disabled}
            onClick={() => {
              if (window.confirm(`Hủy đơn ${order.code}?`))
                void send({ action: 'cancel', id: order.id })
            }}
          >
            Hủy đơn
          </button>
        </p>
      )}
      {ACTIVE.includes(order.status) && (
        <ProgressTimeline
          entries={order.progress}
          empty="Xưởng chưa cập nhật tiến độ. Bạn sẽ nhận thông báo khi có cập nhật mới"
        />
      )}
      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}
    </article>
  )
}

/** Đơn mua lẻ trong khu làm việc của xưởng. */
export function ArtisanRetailOrder({ order }: { order: RetailOrder }) {
  const { send, disabled, error } = useRetailAction()
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [date, setDate] = useState(isoDate(3))
  const working =
    order.status === 'confirmed' || order.status === 'in-production'
  const { contact } = order

  return (
    <article className="quotation-card retail-card" id={`retail-${order.id}`}>
      <OrderHeader order={order} />
      <dl className="admin-facts retail-card__contact">
        <div>
          <dt>Người nhận</dt>
          <dd>
            {contact.name} ·{' '}
            <a href={`tel:${contact.phone}`}>{contact.phone}</a>
          </dd>
        </div>
        <div className="admin-facts__wide">
          <dt>Giao đến</dt>
          <dd>{contact.address}</dd>
        </div>
        {contact.note && (
          <div className="admin-facts__wide">
            <dt>Ghi chú của khách</dt>
            <dd>{contact.note}</dd>
          </div>
        )}
      </dl>

      {order.status === 'placed' && (
        <form
          className="artisan-form retail-card__confirm"
          onSubmit={(event) => {
            event.preventDefault()
            void send({ action: 'confirm', id: order.id, completionDate: date })
          }}
        >
          <fieldset disabled={disabled}>
            <label className="field">
              Ngày dự kiến giao
              <input
                type="date"
                min={isoDate(0)}
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <div className="governance-actions">
              <button type="submit" className="btn btn--primary btn--small">
                Xác nhận đơn
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                aria-expanded={declining}
                onClick={() => setDeclining((value) => !value)}
              >
                Từ chối
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {order.status === 'placed' && declining && (
        <form
          className="artisan-form"
          onSubmit={(event) => {
            event.preventDefault()
            void send({ action: 'decline', id: order.id, reason })
          }}
        >
          <fieldset disabled={disabled}>
            <label className="field">
              Lý do gửi cho khách
              <textarea
                rows={2}
                maxLength={300}
                required
                minLength={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Ví dụ: Lô này đã bán hết, tuần sau xưởng ra mẻ mới"
              />
            </label>
            <button type="submit" className="btn btn--ghost btn--small">
              Gửi lý do và từ chối
            </button>
          </fieldset>
        </form>
      )}

      {ACTIVE.includes(order.status) && (
        <ProgressTimeline
          entries={order.progress}
          empty="Chưa có cập nhật nào. Khách sẽ thấy các mốc bạn gửi ở đây"
        />
      )}
      {working && (
        <ProgressForm
          disabled={disabled}
          lastPercent={
            [...order.progress]
              .reverse()
              .find((entry) => entry.percent !== null)?.percent ?? null
          }
          onSubmit={(entry) =>
            send({ action: 'progress', id: order.id, ...entry })
          }
        />
      )}
      {working && (
        <div className="governance-actions">
          {order.status === 'confirmed' && (
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={disabled}
              onClick={() => void send({ action: 'start', id: order.id })}
            >
              Bắt đầu chuẩn bị
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary btn--small"
            disabled={disabled}
            onClick={() => void send({ action: 'deliver', id: order.id })}
          >
            Đánh dấu đã giao hàng
          </button>
        </div>
      )}
      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}
    </article>
  )
}
