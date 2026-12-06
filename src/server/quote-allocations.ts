import { canBid } from '#/lib/quotation'
import { isoDate } from '#/lib/quote'
import { audit } from './account-admin'
import { withTransaction } from './db'
import { record, UUID_V4 } from './http'
import { notify } from './notifications'
import type { QuotationState } from '#/lib/quotation'
import type { DatabaseSession } from './db'

export function validAllocationVersion(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value < 2_147_483_647
  )
}

/** Snapshot the offered terms; no work starts until the buyer accepts the plan. */
export async function proposeAllocation(adminEmail: string, input: unknown) {
  if (
    !record(input) ||
    typeof input.id !== 'string' ||
    !UUID_V4.test(input.id) ||
    !validAllocationVersion(input.version) ||
    !Array.isArray(input.allocations) ||
    input.allocations.length === 1 ||
    input.allocations.length > 100
  )
    return 400
  const parts: Array<{
    invitationId: string
    quantity: number
    version: number
  }> = []
  for (const item of input.allocations as Array<unknown>) {
    if (
      !record(item) ||
      typeof item.invitationId !== 'string' ||
      !UUID_V4.test(item.invitationId) ||
      !validAllocationVersion(item.version) ||
      typeof item.quantity !== 'number' ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 1_000_000
    )
      return 400
    parts.push({
      invitationId: item.invitationId.toLowerCase(),
      quantity: item.quantity,
      version: item.version,
    })
  }
  if (new Set(parts.map((part) => part.invitationId)).size !== parts.length)
    return 400
  const id = input.id
  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      flow_state: QuotationState
      version: number
      quantity: number
      buyer_email: string | null
    }>(
      `SELECT flow_state, version, (request->>'quantity')::int AS quantity, buyer_email
        FROM quotes WHERE id=$1 FOR UPDATE`,
      [input.id],
    )
    const quote = rows.at(0)
    if (!quote) return 404
    if (
      !canBid(quote.flow_state) ||
      quote.version !== input.version ||
      !quote.buyer_email
    )
      return 409
    if (
      parts.length &&
      parts.reduce((sum, part) => sum + part.quantity, 0) !== quote.quantity
    )
      return 422
    const offers = await client.query<{
      id: string
      version: number
      unit_price: number
      completion_date: string
    }>(
      `SELECT i.id, i.version, i.unit_price, to_char(i.completion_date, 'YYYY-MM-DD') AS completion_date
        FROM quote_invitations i JOIN accounts a ON a.email=i.artisan_email
        JOIN artisan_workshops w ON w.account_email=a.email
        WHERE i.quote_id=$1 AND i.id=ANY($2::uuid[]) AND i.response='offered'
          AND a.role='artisan' AND a.artisan_status='approved' AND a.disabled_at IS NULL
          AND i.completion_date >= $3::date FOR SHARE OF a`,
      [input.id, parts.map((part) => part.invitationId), isoDate(0)],
    )
    if (
      offers.rows.length !== parts.length ||
      parts.some(
        (part) =>
          offers.rows.find((offer) => offer.id === part.invitationId)
            ?.version !== part.version,
      )
    )
      return 409
    await client.query('DELETE FROM quote_assignments WHERE quote_id=$1', [
      input.id,
    ])
    for (const part of parts) {
      const offer = offers.rows.find((item) => item.id === part.invitationId)!
      await client.query(
        `INSERT INTO quote_assignments
        (quote_id, invitation_id, quantity, unit_price, completion_date, offer_version)
        VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          input.id,
          part.invitationId,
          part.quantity,
          offer.unit_price,
          offer.completion_date,
          offer.version,
        ],
      )
    }
    await client.query(
      `UPDATE quotes SET allocation_plan=$2, version=version+1 WHERE id=$1`,
      [input.id, parts.length > 0],
    )
    await audit(
      client,
      adminEmail,
      'allocate-quote',
      id,
      parts.length
        ? `Đề xuất chia ${quote.quantity} sản phẩm cho ${parts.length} xưởng`
        : 'Gỡ phương án phân bổ',
    )
    await notify(
      client,
      quote.buyer_email,
      'allocation-proposed',
      parts.length
        ? 'BQL đề xuất phương án chia đơn cho nhiều xưởng'
        : 'BQL đã gỡ phương án phân bổ',
      parts.length
        ? 'Xem số lượng, giá và ngày hoàn thành của từng xưởng trước khi chấp nhận'
        : 'Bạn vẫn có thể chọn chào giá từ một xưởng',
      '/account',
    )
    return 200
  })
}

export async function acceptAllocation(
  email: string,
  id: string,
  version: unknown,
) {
  if (!validAllocationVersion(version)) return 400
  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      flow_state: QuotationState
      allocation_plan: boolean
      version: number
      quantity: number
    }>(
      `SELECT flow_state, allocation_plan, version, (request->>'quantity')::int AS quantity
        FROM quotes WHERE id=$1 AND buyer_email=$2 FOR UPDATE`,
      [id, email],
    )
    const quote = rows.at(0)
    if (!quote) return 404
    if (!quote.allocation_plan || quote.version !== version) return 409
    if (!canBid(quote.flow_state)) return 200
    const { rows: parts } = await client.query<{
      quantity: number
      valid: boolean
      email: string
    }>(
      `SELECT p.quantity, i.artisan_email AS email,
         (p.state='proposed' AND i.version=p.offer_version AND i.response='offered'
          AND a.role='artisan' AND a.artisan_status='approved' AND a.disabled_at IS NULL
          AND p.completion_date >= $2::date) AS valid
       FROM quote_assignments p JOIN quote_invitations i ON i.quote_id=p.quote_id AND i.id=p.invitation_id
       JOIN accounts a ON a.email=i.artisan_email WHERE p.quote_id=$1 FOR SHARE OF a`,
      [id, isoDate(0)],
    )
    if (
      parts.length < 2 ||
      parts.some((part) => !part.valid) ||
      parts.reduce((sum, part) => sum + part.quantity, 0) !== quote.quantity
    )
      return 409
    await client.query(
      "UPDATE quote_assignments SET state='accepted' WHERE quote_id=$1",
      [id],
    )
    await client.query("UPDATE quotes SET flow_state='accepted' WHERE id=$1", [
      id,
    ])
    for (const part of parts)
      await notify(
        client,
        part.email,
        'order-won',
        'Khách đã chấp nhận phần đơn được BQL phân bổ',
        `Xưởng nhận làm ${part.quantity} sản phẩm. Cập nhật tiến độ và giao phần việc của xưởng`,
        '/artisan?tab=orders',
      )
    return 200
  })
}

/** The parent order finishes only after every assigned workshop has delivered. */
export async function syncAllocatedState(client: DatabaseSession, id: string) {
  await client.query(
    `UPDATE quotes SET
    flow_state=CASE WHEN NOT EXISTS (SELECT 1 FROM quote_assignments WHERE quote_id=$1 AND state<>'delivered')
      THEN 'delivered' ELSE 'in-production' END,
    delivered_at=CASE WHEN NOT EXISTS (SELECT 1 FROM quote_assignments WHERE quote_id=$1 AND state<>'delivered')
      THEN (SELECT MAX(delivered_at) FROM quote_assignments WHERE quote_id=$1) ELSE NULL END
    WHERE id=$1 AND allocation_plan`,
    [id],
  )
}
