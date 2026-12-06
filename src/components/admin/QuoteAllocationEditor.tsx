import { useEffect, useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { formatDate, formatNumber, formatPrice } from '#/lib/format'
import { canBid } from '#/lib/quotation'
import { AllocationSummary } from '#/components/quotation/AllocationSummary'
import type { DirectQuote } from '#/lib/quotation'
import type { FormEvent } from 'react'

export function QuoteAllocationEditor({
  id,
  quantity,
  direct,
}: {
  id: string
  quantity: number
  direct: DirectQuote
}) {
  const router = useRouter()
  const hydrated = useHydrated()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [quantities, setQuantities] = useState<Record<string, number>>(
    Object.fromEntries(
      direct.assignments.map((part) => [part.invitationId, part.quantity]),
    ),
  )
  useEffect(() => {
    setQuantities(
      Object.fromEntries(
        direct.assignments.map((part) => [part.invitationId, part.quantity]),
      ),
    )
  }, [direct.allocationVersion, direct.assignments])
  const offers = direct.offers.filter(
    (offer) => offer.available && offer.workshopName,
  )
  const parts = offers.flatMap((offer) => {
    const count = quantities[offer.invitationId] ?? 0
    return count
      ? [
          {
            invitationId: offer.invitationId,
            quantity: count,
            version: offer.version,
          },
        ]
      : []
  })
  const assigned = parts.reduce((sum, part) => sum + part.quantity, 0)
  const valid =
    parts.length >= 2 &&
    assigned === quantity &&
    parts.every(
      (part) => Number.isSafeInteger(part.quantity) && part.quantity > 0,
    )
  const value = offers.reduce(
    (sum, offer) =>
      sum + (quantities[offer.invitationId] ?? 0) * offer.unitPrice,
    0,
  )

  async function save(clear = false) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'allocate-quote',
          data: {
            id,
            version: direct.allocationVersion,
            allocations: clear ? [] : parts,
          },
        }),
      })
      if (response.ok) {
        setMessage(
          clear
            ? 'Đã gỡ phương án phân bổ'
            : 'Đã gửi phương án cho khách xem và chấp nhận',
        )
        await router.invalidate()
      } else if (response.status === 409 || response.status === 404) {
        await router.invalidate()
        setError(
          'Đơn hoặc chào giá vừa thay đổi. Kiểm tra dữ liệu mới rồi phân bổ lại',
        )
      } else if (response.status === 422)
        setError('Tổng số lượng phân bổ phải bằng số lượng khách yêu cầu')
      else
        setError('Chưa lưu được phương án. Kiểm tra quyền quản trị và thử lại')
    } catch {
      setError('Không thể kết nối. Tải lại dữ liệu trước khi thử gửi lại')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) void save()
  }

  return (
    <div className="allocation-editor">
      <AllocationSummary direct={direct} />
      {canBid(direct.state) && (
        <form onSubmit={submit} method="post">
          <fieldset disabled={busy || !hydrated}>
            <legend>Chia đơn cho nhiều xưởng</legend>
            <p>
              Chọn ít nhất 2 xưởng đã chào giá. Tổng phân bổ phải đủ{' '}
              {formatNumber(quantity)} sản phẩm; giá và ngày hoàn thành lấy từ
              chào giá của từng xưởng.
            </p>
            {offers.length >= 2 ? (
              <>
                <div className="allocation-editor__rows">
                  {offers.map((offer) => (
                    <label
                      className="allocation-editor__row"
                      key={offer.invitationId}
                    >
                      <span>
                        <strong>{offer.workshopName}</strong>
                        <small>
                          {formatPrice(offer.unitPrice)} / sản phẩm ·{' '}
                          {formatDate(offer.completionDate)}
                        </small>
                      </span>
                      <span className="field">
                        Số lượng cho {offer.workshopName}
                        <input
                          type="number"
                          min={0}
                          max={quantity}
                          step={1}
                          value={quantities[offer.invitationId] || ''}
                          placeholder="0"
                          onChange={(event) =>
                            setQuantities({
                              ...quantities,
                              [offer.invitationId]: Number(event.target.value),
                            })
                          }
                        />
                      </span>
                    </label>
                  ))}
                </div>
                <div className="allocation-editor__totals" aria-live="polite">
                  <p>
                    Đã phân bổ{' '}
                    <strong>
                      {formatNumber(assigned)} / {formatNumber(quantity)}
                    </strong>
                  </p>
                  <p>
                    Tổng dự kiến <strong>{formatPrice(value)}</strong>
                  </p>
                  {assigned !== quantity && (
                    <p>
                      {assigned > quantity
                        ? `Vượt ${formatNumber(assigned - quantity)}`
                        : `Còn ${formatNumber(quantity - assigned)}`}{' '}
                      sản phẩm
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  className="btn btn--primary btn--small"
                  disabled={!valid}
                >
                  {busy ? 'Đang gửi…' : 'Gửi phương án cho khách'}
                </button>
              </>
            ) : (
              <p className="notice">
                Cần ít nhất 2 xưởng có hồ sơ và chào giá còn hiệu lực để chia
                đơn. Khách vẫn có thể chọn riêng một chào giá.
              </p>
            )}
            {direct.allocationPlan && (
              <button
                type="button"
                className="text-button"
                onClick={() => void save(true)}
              >
                Gỡ phương án
              </button>
            )}
          </fieldset>
        </form>
      )}
      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
