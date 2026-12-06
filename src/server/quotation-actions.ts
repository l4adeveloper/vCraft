import { parseImageUrl } from '#/lib/images'
import { canBid, MAX_PROGRESS_PHOTOS, validUnitPrice } from '#/lib/quotation'
import { isoDate, isValidDate } from '#/lib/quote'
import { database, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import { notify } from './notifications'
import { acceptAllocation, syncAllocatedState } from './quote-allocations'
import type { PoolClient } from 'pg'
import type { QuotationState } from '#/lib/quotation'

type Actor = { role: 'customer' | 'artisan'; email: string }

const ORDER_STEPS: Record<
  'start' | 'deliver',
  {
    from: QuotationState
    to: QuotationState
    kind: string
    title: string
  }
> = {
  start: {
    from: 'accepted',
    to: 'in-production',
    kind: 'order-started',
    title: 'Xưởng đã bắt đầu sản xuất đơn của bạn',
  },
  deliver: {
    from: 'in-production',
    to: 'delivered',
    kind: 'order-delivered',
    title: 'Xưởng đã giao đơn hàng của bạn',
  },
}

function validVersion(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value < 2_147_483_647
  )
}

export async function actOnQuotation(actor: Actor, input: unknown) {
  if (!record(input)) return 400
  const { id, action } = input
  if (typeof id !== 'string' || !UUID_V4.test(id)) return 400

  if (actor.role === 'customer') {
    if (action === 'accept-allocation')
      return acceptAllocation(actor.email, id, input.version)
    if (action === 'delete') {
      const result = await database().query(
        `DELETE FROM quotes
         WHERE id = $1 AND buyer_email = $2 AND (
           flow_state IN ('draft', 'sent', 'bidding') OR (flow_state IS NULL AND status = 'new')
         )`,
        [id, actor.email],
      )
      return result.rowCount ? 200 : 404
    }

    const { invitationId, version } = input
    if (
      action !== 'choose' ||
      typeof invitationId !== 'string' ||
      !UUID_V4.test(invitationId) ||
      !validVersion(version)
    )
      return 400

    return withTransaction(async (client) => {
      const { rows } = await client.query<{
        flow_state: QuotationState
        accepted_invitation_id: string | null
      }>(
        `SELECT flow_state, accepted_invitation_id FROM quotes
         WHERE id = $1 AND buyer_email = $2 AND flow_state IS NOT NULL FOR UPDATE`,
        [id, actor.email],
      )
      const quote = rows.at(0)
      if (!quote) return 404
      if (!canBid(quote.flow_state)) {
        return quote.accepted_invitation_id === invitationId.toLowerCase()
          ? 200
          : 409
      }
      const offer = await client.query(
        `SELECT 1 FROM quote_invitations i
         JOIN accounts a ON a.email = i.artisan_email AND a.artisan_status = 'approved'
           AND a.disabled_at IS NULL
         WHERE i.quote_id = $1 AND i.id = $2 AND i.version = $3
           AND i.response = 'offered' AND i.completion_date >= $4::date
         FOR SHARE OF a`,
        [id, invitationId, version, isoDate(0)],
      )
      if (!offer.rowCount) return 409

      await client.query('DELETE FROM quote_assignments WHERE quote_id=$1', [
        id,
      ])
      await client.query(
        `UPDATE quotes SET flow_state = 'accepted', accepted_invitation_id = $2, allocation_plan=FALSE, version=version+1 WHERE id = $1`,
        [id, invitationId],
      )
      const winner = await client.query<{ email: string; type: string }>(
        `SELECT i.artisan_email AS email, q.request->>'productType' AS type
         FROM quote_invitations i JOIN quotes q ON q.id = i.quote_id
         WHERE i.quote_id = $1 AND i.id = $2`,
        [id, invitationId],
      )
      const won = winner.rows.at(0)
      if (won)
        await notify(
          client,
          won.email,
          'order-won',
          `Khách đã chọn chào giá của xưởng: ${won.type}`,
          'Bắt đầu sản xuất và cập nhật tiến độ để khách theo dõi',
          '/artisan?tab=orders',
        )
      return 200
    })
  }

  if (action === 'progress') return saveProgress(actor.email, id, input)

  if (
    action !== 'offer' &&
    action !== 'decline' &&
    action !== 'restore' &&
    action !== 'hide' &&
    action !== 'start' &&
    action !== 'deliver'
  )
    return 400
  const { version, unitPrice, completionDate } = input
  if (action !== 'start' && action !== 'deliver' && !validVersion(version))
    return 400
  if (
    action === 'offer' &&
    (!validUnitPrice(unitPrice) ||
      typeof completionDate !== 'string' ||
      !isValidDate(completionDate) ||
      completionDate < isoDate(0))
  )
    return 400

  return withTransaction(async (client) => {
    // All responses and awards take the request lock before reading offer terms.
    const locked = await client.query<{
      flow_state: QuotationState
      accepted_invitation_id: string | null
      allocation_plan: boolean
    }>(
      `SELECT flow_state, accepted_invitation_id, allocation_plan FROM quotes
       WHERE id = $1 AND flow_state IS NOT NULL FOR UPDATE`,
      [id],
    )
    const request = locked.rows.at(0)
    if (!request) return 404
    const { rows } = await client.query<{
      id: string
      response: 'pending' | 'offered' | 'declined'
      version: number
    }>(
      `SELECT i.id, i.response, i.version FROM quote_invitations i
       JOIN accounts a ON a.email = i.artisan_email AND a.artisan_status = 'approved'
       WHERE i.quote_id = $1 AND i.artisan_email = $2 FOR SHARE OF a`,
      [id, actor.email],
    )
    const invitation = rows.at(0)
    if (!invitation) return 404
    const quote = { ...request, ...invitation }

    if (action === 'start' || action === 'deliver') {
      if (quote.allocation_plan) {
        const { rows: parts } = await client.query<{ state: string }>(
          'SELECT state FROM quote_assignments WHERE quote_id=$1 AND invitation_id=$2',
          [id, quote.id],
        )
        const part = parts.at(0)
        if (!part || part.state === 'proposed') return 403
        const step = ORDER_STEPS[action]
        if (
          part.state === step.to ||
          (action === 'start' && part.state === 'delivered')
        )
          return 200
        if (part.state !== step.from) return 409
        await client.query(
          `UPDATE quote_assignments SET state=$3,
          delivered_at=CASE WHEN $3='delivered' THEN CURRENT_TIMESTAMP ELSE NULL END
          WHERE quote_id=$1 AND invitation_id=$2`,
          [id, quote.id, step.to],
        )
        await syncAllocatedState(client, id)
        await notifyBuyer(
          client,
          id,
          step.kind,
          action === 'deliver'
            ? 'Một xưởng đã giao phần được phân bổ'
            : 'Một xưởng đã bắt đầu phần được phân bổ',
        )
        return 200
      }
      if (quote.accepted_invitation_id !== quote.id) return 403
      const step = ORDER_STEPS[action]
      if (quote.flow_state === step.to) return 200
      if (quote.flow_state !== step.from) return 409
      await client.query(
        `UPDATE quotes SET flow_state = $2,
        delivered_at = CASE WHEN $2 = 'delivered'
          THEN COALESCE(delivered_at, CURRENT_TIMESTAMP) ELSE delivered_at END
        WHERE id = $1`,
        [id, step.to],
      )
      await notifyBuyer(client, id, step.kind, step.title)
      return 200
    }

    if (quote.version !== version) return 409
    if (action === 'hide') {
      if (quote.response !== 'declined') return 409
      await client.query(
        `UPDATE quote_invitations SET hidden = TRUE, version = version + 1
         WHERE quote_id = $1 AND id = $2`,
        [id, quote.id],
      )
      return 200
    }

    if (!canBid(quote.flow_state)) return 409
    if ((action === 'restore') !== (quote.response === 'declined')) return 409
    const response =
      action === 'offer'
        ? 'offered'
        : action === 'decline'
          ? 'declined'
          : 'pending'
    await client.query(
      `UPDATE quote_invitations SET response = $3, unit_price = $4, completion_date = $5,
         hidden = FALSE, version = version + 1,
         responded_at = CASE WHEN $3 = 'pending' THEN responded_at
           ELSE COALESCE(responded_at, CURRENT_TIMESTAMP) END
       WHERE quote_id = $1 AND id = $2`,
      [
        id,
        quote.id,
        response,
        action === 'offer' ? unitPrice : null,
        action === 'offer' ? completionDate : null,
      ],
    )
    if (action === 'offer' && quote.flow_state === 'sent')
      await client.query(
        "UPDATE quotes SET flow_state = 'bidding' WHERE id = $1",
        [id],
      )
    if (action === 'offer' && quote.response !== 'offered')
      await notifyBuyer(client, id, 'offer', 'Có chào giá mới từ xưởng')
    return 200
  })
}

/** Báo cho khách (nếu yêu cầu gắn tài khoản) về thay đổi của đơn. */
async function notifyBuyer(
  client: Pick<PoolClient, 'query'>,
  id: string,
  kind: string,
  title: string,
  body = '',
) {
  const { rows } = await client.query<{
    buyer_email: string | null
    type: string
  }>(
    `SELECT buyer_email, request->>'productType' AS type FROM quotes WHERE id = $1`,
    [id],
  )
  const quote = rows.at(0)
  if (quote?.buyer_email)
    await notify(
      client,
      quote.buyer_email,
      kind,
      `${title}: ${quote.type}`,
      body,
      '/account',
    )
}

/**
 * Xưởng được chọn ghi một mốc tiến độ cho đơn đang làm. Mốc đầu tiên của đơn
 * vừa chốt cũng chuyển đơn sang "đang sản xuất".
 */
async function saveProgress(
  email: string,
  id: string,
  input: Record<string, unknown>,
) {
  const stage = cleanText(input.stage, 1, 80)
  const note = cleanText(input.note ?? '', 0, 600)
  const { percent, photoUrls } = input
  if (
    !stage ||
    note === null ||
    (percent != null &&
      (typeof percent !== 'number' ||
        !Number.isInteger(percent) ||
        percent < 0 ||
        percent > 100)) ||
    !Array.isArray(photoUrls) ||
    photoUrls.length > MAX_PROGRESS_PHOTOS
  )
    return 400
  const photos = (photoUrls as Array<unknown>).map(parseImageUrl)
  if (photos.some((url) => url === null)) return 400

  return withTransaction(async (client) => {
    // Lock the parent first, matching choose/propose/deliver and avoiding lost transitions.
    const { rows } = await client.query<{
      flow_state: QuotationState
      allocation_plan: boolean
    }>(
      `SELECT q.flow_state, q.allocation_plan FROM quotes q
       WHERE q.id = $1 FOR UPDATE OF q`,
      [id],
    )
    const quote = rows.at(0)
    if (!quote) return 404
    const { rows: owned } = await client.query<{
      id: string
      state: QuotationState
    }>(
      `SELECT i.id, CASE WHEN q.allocation_plan THEN p.state ELSE q.flow_state END AS state
       FROM quote_invitations i JOIN quotes q ON q.id=i.quote_id
       LEFT JOIN quote_assignments p ON p.quote_id=i.quote_id AND p.invitation_id=i.id
       JOIN accounts a ON a.email=i.artisan_email AND a.artisan_status='approved' AND a.disabled_at IS NULL
       WHERE q.id=$1 AND i.artisan_email=$2 AND (
         (q.allocation_plan AND p.state<>'proposed') OR q.accepted_invitation_id=i.id) FOR SHARE OF a`,
      [id, email],
    )
    const part = owned.at(0)
    if (!part) return 404
    if (part.state !== 'accepted' && part.state !== 'in-production') return 409
    await client.query(
      `INSERT INTO quote_progress (id, quote_id, stage, note, photo_urls, percent, invitation_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        crypto.randomUUID(),
        id,
        stage,
        note,
        photos,
        percent ?? null,
        quote.allocation_plan ? part.id : null,
      ],
    )
    if (quote.allocation_plan) {
      await client.query(
        "UPDATE quote_assignments SET state='in-production' WHERE quote_id=$1 AND invitation_id=$2",
        [id, part.id],
      )
      await syncAllocatedState(client, id)
    } else if (quote.flow_state === 'accepted')
      await client.query(
        "UPDATE quotes SET flow_state = 'in-production' WHERE id = $1",
        [id],
      )
    await notifyBuyer(
      client,
      id,
      'progress',
      `Đơn vừa cập nhật tiến độ (${stage}${percent != null ? `, ${percent}%` : ''})`,
      note,
    )
    return 200
  })
}
