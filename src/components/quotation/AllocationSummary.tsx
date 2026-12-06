import { formatDate, formatNumber, formatPrice } from '#/lib/format'
import { QUOTATION_STATES } from '#/lib/quotation'
import { ProgressTimeline } from './OrderProgress'
import type { DirectQuote } from '#/lib/quotation'
import './allocations.css'

export function AllocationSummary({ direct }: { direct: DirectQuote }) {
  if (!direct.allocationPlan) return null
  const proposed = direct.assignments.some((part) => part.state === 'proposed')
  const total = direct.assignments.reduce(
    (sum, part) => sum + part.quantity * part.unitPrice,
    0,
  )
  const delivered = direct.assignments.reduce(
    (sum, part) => sum + (part.state === 'delivered' ? part.quantity : 0),
    0,
  )
  return (
    <section className="allocation-summary" aria-label="Phương án phân bổ">
      <div className="allocation-summary__heading">
        <h4>
          {proposed ? 'Phương án BQL đề xuất' : 'Phân bổ đã được chấp nhận'}
        </h4>
        <span className="admin-status">
          {proposed
            ? 'Chờ khách chấp nhận'
            : `${formatNumber(delivered)} sản phẩm đã giao`}
        </span>
      </div>
      <ul className="allocation-summary__list">
        {direct.assignments.map((part) => (
          <li key={part.invitationId}>
            <div className="allocation-summary__part">
              <div>
                <strong>{part.workshopName ?? part.artisanName}</strong>
                <p>
                  {formatNumber(part.quantity)} sản phẩm ×{' '}
                  {formatPrice(part.unitPrice)}
                </p>
                <p>Hoàn thành {formatDate(part.completionDate)}</p>
              </div>
              <div className="allocation-summary__amount">
                <strong>{formatPrice(part.quantity * part.unitPrice)}</strong>
                <p>
                  {part.state === 'proposed'
                    ? part.available
                      ? 'Chưa bắt đầu sản xuất'
                      : 'Chào giá đã thay đổi hoặc hết hiệu lực'
                    : QUOTATION_STATES[part.state]}
                </p>
              </div>
            </div>
            {part.state !== 'proposed' && (
              <details className="allocation-summary__progress">
                <summary>
                  Tiến độ của {part.workshopName ?? part.artisanName}
                </summary>
                <ProgressTimeline
                  entries={part.progress}
                  empty="Xưởng chưa ghi mốc tiến độ"
                />
              </details>
            )}
          </li>
        ))}
      </ul>
      <p className="allocation-summary__total">
        Tổng giá trị <strong>{formatPrice(total)}</strong>
      </p>
      {proposed && (
        <p className="allocation-summary__note">
          Các xưởng chỉ bắt đầu sau khi khách chấp nhận toàn bộ phương án.
        </p>
      )}
    </section>
  )
}
