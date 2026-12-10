import { QUOTE_STATUSES } from '#/data/types'
import { isoDate, isValidDate, validate } from '#/lib/quote'
import { validUnitPrice } from '#/lib/quotation'
import { getCatalog } from './catalog'
import { database, withTransaction } from './db'
import { record, UUID_V4 } from './http'
import { notifyMany } from './notifications'
import type { ArtisanQuote, QuoteReply } from '#/lib/artisan'
import type { Catalog } from '#/lib/catalog'
import type {
  ArtisanInvitation,
  DirectQuote,
  QuotationState,
  QuoteDraft,
  SentQuote,
} from '#/lib/quotation'
import type {
  AdminQuote,
  QuoteAllocation,
  QuoteInput,
  QuoteReceipt,
  QuoteStatus,
} from '#/data/types'

const PAGE_SIZE = 25

type QuoteRow = {
  id: string
  created_at: Date
  request: QuoteInput
  status: QuoteStatus
  allocations: Array<QuoteAllocation>
  version: number
  flow_state: QuotationState | 'draft' | null
}

/** Các mốc tiến độ của đơn `q`, cũ trước mới sau. */
const progressJson = (scope: string) => `COALESCE((
  SELECT jsonb_agg(jsonb_build_object(
    'id', p.id, 'stage', p.stage, 'note', p.note, 'photoUrls', p.photo_urls, 'percent', p.percent,
    'createdAt', to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  ) ORDER BY p.created_at)
   FROM quote_progress p WHERE p.quote_id = q.id AND ${scope}
), '[]'::jsonb)`
const PROGRESS = progressJson('p.invitation_id IS NULL')

const directQuote = (
  todayParameter: 2 | 3,
) => `CASE WHEN q.flow_state IS NOT NULL THEN (
  SELECT jsonb_build_object(
    'state', q.flow_state, 'acceptedInvitationId', q.accepted_invitation_id, 'progress', ${PROGRESS},
    'allocationPlan', q.allocation_plan, 'allocationVersion', q.version,
    'assignments', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'invitationId', part.invitation_id, 'artisanName', ai.artisan_name, 'workshopName', aw.name,
      'quantity', part.quantity, 'unitPrice', part.unit_price,
      'completionDate', to_char(part.completion_date, 'YYYY-MM-DD'), 'state', part.state,
      'available', (aa.artisan_status='approved' AND aa.disabled_at IS NULL
        AND ai.response='offered' AND ai.version=part.offer_version AND part.completion_date >= $${todayParameter}::date),
      'progress', ${progressJson('p.invitation_id = part.invitation_id')}
    ) ORDER BY ai.artisan_name, part.invitation_id)
      FROM quote_assignments part JOIN quote_invitations ai ON ai.quote_id=part.quote_id AND ai.id=part.invitation_id
      JOIN accounts aa ON aa.email=ai.artisan_email LEFT JOIN artisan_workshops aw ON aw.account_email=aa.email
      WHERE part.quote_id=q.id), '[]'::jsonb),
    'sentCount', COUNT(*), 'declinedCount', COUNT(*) FILTER (WHERE i.response = 'declined'),
    'offers', COALESCE(jsonb_agg(jsonb_build_object(
      'invitationId', i.id, 'artisanName', i.artisan_name, 'workshopName', w.name,
      'unitPrice', i.unit_price,
      'completionDate', to_char(i.completion_date, 'YYYY-MM-DD'), 'version', i.version,
      'available', COALESCE(a.artisan_status = 'approved' AND a.disabled_at IS NULL AND i.completion_date >= $${todayParameter}::date, FALSE)
    ) ORDER BY i.unit_price, i.completion_date, i.id) FILTER (WHERE i.response = 'offered'), '[]'::jsonb)
  )
  FROM quote_invitations i JOIN accounts a ON a.email = i.artisan_email
  LEFT JOIN artisan_workshops w ON w.account_email = i.artisan_email
  WHERE i.quote_id = q.id
) END AS direct`

const REPLY_FIELDS = `w.id AS "workshopId", w.name AS "workshopName",
  r.message, r.unit_price AS "unitPrice", r.quantity`

const QUOTE_REPLIES = `COALESCE((
  SELECT jsonb_agg(to_jsonb(reply) - 'updated_at' ORDER BY reply.updated_at DESC) FROM (
    SELECT ${REPLY_FIELDS}, r.updated_at FROM artisan_quote_replies r
    JOIN artisan_workshops w ON w.id = r.workshop_id
    WHERE r.quote_id = q.id
  ) reply
), '[]'::jsonb) AS replies`

export async function getQuoteWorkshops() {
  const { rows } = await database().query<{
    id: string
    name: string
    active: boolean
  }>(
    `SELECT w.id, w.name, a.artisan_status = 'approved' AS active
     FROM artisan_workshops w JOIN accounts a ON a.email = w.account_email
     ORDER BY w.name, w.id`,
  )
  // Yêu cầu cũ có thể còn phân bổ cho xưởng mẫu đã bỏ: vẫn hiện để giữ hoặc giảm,
  // nhưng không được giao thêm.
  const legacy = await database().query<{ id: string }>(
    `SELECT DISTINCT e->>'workshopId' AS id
     FROM quotes q, jsonb_array_elements(q.allocations) e
     WHERE NOT EXISTS (
       SELECT 1 FROM artisan_workshops w WHERE w.id::text = e->>'workshopId'
     )
     ORDER BY 1`,
  )
  return [
    ...rows,
    ...legacy.rows.map(({ id }) => ({
      id,
      name: `Xưởng mẫu cũ (${id})`,
      active: false,
    })),
  ]
}

const formatQuantity = (value: number) =>
  new Intl.NumberFormat('vi-VN').format(value)

export function quoteCode(id: string) {
  return `YC-${Buffer.from(id.replaceAll('-', ''), 'hex').toString('base64url')}`
}

/** "YC-…" → UUID của yêu cầu; `null` nếu chuỗi không phải mã hợp lệ. */
function idFromCode(code: string) {
  const match = /^YC-([A-Za-z0-9_-]{22})$/.exec(code.trim())
  if (!match) return null
  const hex = Buffer.from(match[1], 'base64url').toString('hex')
  if (hex.length !== 32) return null
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  return UUID_V4.test(id) ? id : null
}

/** Điều kiện tìm kiếm cho danh sách yêu cầu; tham số bắt đầu từ `$from`. */
function quoteSearch(query: string, from: number) {
  // Bản nháp chỉ khách hàng thấy; Ban quản lý chỉ xem yêu cầu đã gửi.
  const sent = `WHERE q.flow_state IS DISTINCT FROM 'draft'`
  const text = query.trim()
  if (!text) return { where: sent, params: [] as Array<string> }
  const id = idFromCode(text)
  if (id) return { where: `${sent} AND q.id = $${from}::uuid`, params: [id] }
  const pattern = `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
  return {
    where: `${sent} AND (q.request->>'name' ILIKE $${from} OR q.request->>'organization' ILIKE $${from}
      OR q.request->>'email' ILIKE $${from} OR q.request->>'productType' ILIKE $${from}
      OR q.request->>'phone' ILIKE $${from})`,
    params: [pattern],
  }
}

function receipt(id: string, input: QuoteInput): QuoteReceipt {
  return {
    id,
    code: quoteCode(id),
    quantity: input.quantity,
    productType: input.productType,
    deadline: input.deadline,
  }
}

/** Chuỗi PostgreSQL JSONB lưu được: không có ký tự null hay nửa cặp surrogate. */
function storable(text: string) {
  return !text.includes('\0') && !/\p{Surrogate}/u.test(text)
}

/** Mã sản phẩm hợp lệ: sản phẩm đang hiện công khai của một xưởng đã duyệt. */
async function knownProduct(productId: string) {
  if (!UUID_V4.test(productId)) return false
  const product = await database().query(
    `SELECT 1 FROM artisan_products p
     JOIN artisan_workshops w ON w.id = p.workshop_id
     JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
       AND a.disabled_at IS NULL AND w.moderation_note IS NULL
     WHERE p.id = $1 AND NOT p.hidden AND p.moderation_note IS NULL`,
    [productId],
  )
  return Boolean(product.rowCount)
}

function normalizeProductId(productId: string) {
  return UUID_V4.test(productId) ? productId.toLowerCase() : productId
}

type DraftRequest = Omit<QuoteInput, 'quantity'> & {
  quantity: number | null
  targetUnitPrice: number | null
}

const DRAFT_TEXT_LIMITS = {
  productType: 40,
  deadline: 10,
  budget: 40,
  customization: 1200,
  name: 120,
  organization: 160,
  email: 254,
  phone: 32,
} as const

/** Kiểm tra lỏng cho bản nháp: được bỏ trống, nhưng không lưu giá trị sai kiểu. */
function draftRequest(
  value: Record<string, unknown>,
  catalog: Catalog,
): DraftRequest | null {
  const text = {} as Record<keyof typeof DRAFT_TEXT_LIMITS, string>
  for (const [field, limit] of Object.entries(DRAFT_TEXT_LIMITS)) {
    const raw = value[field] ?? ''
    if (typeof raw !== 'string' || raw.length > limit || !storable(raw))
      return null
    text[field as keyof typeof DRAFT_TEXT_LIMITS] = raw
  }
  const { quantity, targetUnitPrice, productId } = value
  if (
    (text.productType && !catalog.productTypes.includes(text.productType)) ||
    (text.budget && !catalog.budgets.includes(text.budget)) ||
    (text.deadline && !isValidDate(text.deadline)) ||
    (quantity != null &&
      (typeof quantity !== 'number' ||
        !Number.isSafeInteger(quantity) ||
        quantity < 0 ||
        quantity > 1_000_000)) ||
    (targetUnitPrice != null && !validUnitPrice(targetUnitPrice)) ||
    (productId != null && typeof productId !== 'string')
  )
    return null
  return {
    ...text,
    quantity: quantity ?? null,
    targetUnitPrice: targetUnitPrice ?? null,
    productId: productId ? normalizeProductId(productId) : undefined,
  }
}

/** Lưu hoặc cập nhật bản nháp của khách; bản đã gửi thì không sửa được nữa. */
export async function saveQuoteDraft(value: unknown, buyerEmail: string) {
  if (!record(value) || typeof value.id !== 'string' || !UUID_V4.test(value.id))
    return 400
  const request = draftRequest(value, await getCatalog())
  if (!request) return 400
  if (request.productId && !(await knownProduct(request.productId))) return 400
  const { rows } = await database().query<{ created_at: Date }>(
    `INSERT INTO quotes (id, request, buyer_email, flow_state) VALUES ($1, $2, $3, 'draft')
     ON CONFLICT (id) DO UPDATE SET request = EXCLUDED.request, created_at = CURRENT_TIMESTAMP
     WHERE quotes.buyer_email = EXCLUDED.buyer_email AND quotes.flow_state = 'draft'
     RETURNING created_at`,
    [value.id.toLowerCase(), request, buyerEmail],
  )
  const saved = rows.at(0)
  return saved
    ? { id: value.id.toLowerCase(), savedAt: saved.created_at.toISOString() }
    : 409
}

/**
 * Xưởng phù hợp: nhận làm loại sản phẩm này (khai trong hồ sơ), đã đăng sản phẩm
 * cùng loại, hoặc sở hữu sản phẩm khách đang hỏi. `$1` là loại, `$2` là mã sản phẩm.
 */
const SUITABLE = `COALESCE(w.product_types @> ARRAY[$1::text] OR EXISTS (
  SELECT 1 FROM artisan_products p
  WHERE p.workshop_id = w.id AND (p.product_type = $1 OR p.id::text = $2)
), FALSE)`

export async function createQuote(value: unknown, buyerEmail: string) {
  if (!record(value)) return null
  const catalog = await getCatalog()
  const {
    id,
    productType,
    quantity,
    deadline,
    budget,
    customization,
    name,
    organization,
    email,
    phone,
    productId,
    targetUnitPrice,
  } = value
  if (
    !validUnitPrice(targetUnitPrice) ||
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    typeof productType !== 'string' ||
    !catalog.productTypes.includes(productType) ||
    typeof quantity !== 'number' ||
    typeof deadline !== 'string' ||
    typeof budget !== 'string' ||
    !catalog.budgets.includes(budget) ||
    typeof customization !== 'string' ||
    typeof name !== 'string' ||
    typeof organization !== 'string' ||
    typeof email !== 'string' ||
    typeof phone !== 'string' ||
    (productId != null && typeof productId !== 'string')
  )
    return null

  const input: QuoteInput & { targetUnitPrice: number } = {
    productType,
    quantity,
    deadline,
    budget,
    customization: customization.trim(),
    name: name.trim(),
    organization: organization.trim(),
    email: email.trim(),
    phone: phone.trim(),
    targetUnitPrice,
    productId: productId ? normalizeProductId(productId) : undefined,
  }
  const key = id.toLowerCase()

  const sentReceipt = async (request: QuoteInput): Promise<SentQuote> => {
    const { rows } = await database().query<{
      recipients: number
      matched: boolean
    }>(
      `SELECT COUNT(*)::int AS recipients, COALESCE(bool_or(${SUITABLE}), FALSE) AS matched
       FROM quote_invitations i LEFT JOIN artisan_workshops w ON w.account_email = i.artisan_email
       WHERE i.quote_id = $3`,
      [request.productType, request.productId ?? '', key],
    )
    return { ...receipt(key, request), ...rows[0] }
  }

  const existing = await database().query<
    Pick<QuoteRow, 'request' | 'flow_state'> & {
      buyer_email: string | null
    }
  >('SELECT request, buyer_email, flow_state FROM quotes WHERE id = $1', [key])
  const stored = existing.rows.at(0)
  if (stored && stored.buyer_email !== buyerEmail) return null
  // Gửi lại cùng một yêu cầu (bấm hai lần, mạng chập chờn) trả về biên nhận cũ.
  if (stored && stored.flow_state !== 'draft')
    return sentReceipt(stored.request)

  if (input.productId && !(await knownProduct(input.productId))) return null
  if (Object.keys(validate({ ...input, quantity: String(quantity) })).length)
    return null
  if (
    Object.values(input).some(
      (field) => typeof field === 'string' && !storable(field),
    )
  )
    return null

  const sent = await withTransaction(async (client) => {
    const { rows: artisans } = await client.query<{
      email: string
      label: string
      suitable: boolean
    }>(
      `WITH approved AS (
         SELECT a.email, COALESCE(NULLIF(a.display_name, ''), w.name, 'Nghệ nhân') AS label,
           ${SUITABLE} AS suitable
         FROM accounts a LEFT JOIN artisan_workshops w ON w.account_email = a.email
         WHERE a.role = 'artisan' AND a.artisan_status = 'approved'
       )
       SELECT email, label, suitable FROM approved
       WHERE suitable OR NOT EXISTS (SELECT 1 FROM approved WHERE suitable)`,
      [input.productType, input.productId ?? ''],
    )
    if (!artisans.length) return 'no-artisans' as const

    // Bản nháp chuyển sang "đã gửi"; yêu cầu mới thì thêm thẳng.
    const promoted = await client.query(
      `UPDATE quotes SET request = $2, flow_state = 'sent', created_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND buyer_email = $3 AND flow_state = 'draft'`,
      [key, input, buyerEmail],
    )
    const inserted = promoted.rowCount
      ? promoted
      : await client.query(
          `INSERT INTO quotes (id, request, buyer_email, flow_state) VALUES ($1, $2, $3, 'sent')
           ON CONFLICT (id) DO NOTHING`,
          [key, input, buyerEmail],
        )
    if (!inserted.rowCount) return 'concurrent' as const
    await client.query(
      `INSERT INTO quote_invitations (quote_id, id, artisan_email, artisan_name)
       SELECT $1, id, email, label
       FROM unnest($2::uuid[], $3::text[], $4::text[]) AS recipient(id, email, label)`,
      [
        key,
        artisans.map(() => crypto.randomUUID()),
        artisans.map((artisan) => artisan.email),
        artisans.map((artisan) => artisan.label),
      ],
    )
    await notifyMany(
      client,
      artisans.map((artisan) => artisan.email),
      'new-request',
      `Yêu cầu báo giá mới: ${formatQuantity(input.quantity)} × ${input.productType}`,
      `Hạn giao ${input.deadline}`,
      '/artisan?tab=quotes',
    )
    return {
      ...receipt(key, input),
      recipients: artisans.length,
      matched: artisans.some((artisan) => artisan.suitable),
    }
  })
  if (sent !== 'concurrent') return sent
  const concurrent = await database().query<Pick<QuoteRow, 'request'>>(
    `SELECT request FROM quotes WHERE id = $1 AND buyer_email = $2 AND flow_state <> 'draft'`,
    [key, buyerEmail],
  )
  const retried = concurrent.rows.at(0)
  return retried ? sentReceipt(retried.request) : null
}

export async function getQuotes(page: number, query = '') {
  const db = database()
  const countSearch = quoteSearch(query, 1)
  const count = await db.query<{ total: string }>(
    `SELECT COUNT(*) AS total FROM quotes q ${countSearch.where}`,
    countSearch.params,
  )
  const total = Number(count.rows[0].total)
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const currentPage = Math.max(1, Math.min(page, pages))
  const search = quoteSearch(query, 4)
  const { rows } = await db.query<
    QuoteRow & {
      replies: Array<QuoteReply>
      productName: string | null
      direct: DirectQuote | null
    }
  >(
    `SELECT q.*, ${QUOTE_REPLIES}, ${directQuote(3)}, p.name AS "productName"
     FROM quotes q LEFT JOIN artisan_products p ON p.id::text = q.request->>'productId'
     ${search.where}
     ORDER BY q.created_at DESC, q.id DESC LIMIT $1 OFFSET $2`,
    [PAGE_SIZE, (currentPage - 1) * PAGE_SIZE, isoDate(0), ...search.params],
  )
  const quotes = rows.map(
    (
      row,
    ): AdminQuote & {
      replies: Array<QuoteReply>
      productName: string | null
      direct: DirectQuote | null
    } => ({
      ...row.request,
      ...receipt(row.id, row.request),
      createdAt: row.created_at.toISOString(),
      status: row.status,
      allocations: row.allocations,
      version: row.version,
      replies: row.replies,
      productName: row.productName,
      direct: row.direct,
    }),
  )
  return { quotes, total, page: currentPage, pages }
}

export async function getBuyerQuotes(email: string) {
  const { rows } = await database().query<
    Pick<QuoteRow, 'id' | 'request' | 'status'> & {
      replies: Array<QuoteReply>
      direct: DirectQuote | null
    }
  >(
    `SELECT q.id, q.request, q.status, ${QUOTE_REPLIES}, ${directQuote(2)}
     FROM quotes q WHERE q.buyer_email = $1 AND q.flow_state IS DISTINCT FROM 'draft'
     ORDER BY q.created_at DESC, q.id DESC`,
    [email, isoDate(0)],
  )
  return rows.map(({ id, request, status, replies, direct }) => ({
    ...receipt(id, request),
    status,
    replies,
    direct,
  }))
}

export async function getBuyerDrafts(email: string) {
  const { rows } = await database().query<{
    id: string
    created_at: Date
    request: DraftRequest
    productName: string | null
  }>(
    `SELECT q.id, q.created_at, q.request, p.name AS "productName"
     FROM quotes q LEFT JOIN artisan_products p ON p.id::text = q.request->>'productId'
     WHERE q.buyer_email = $1 AND q.flow_state = 'draft'
     ORDER BY q.created_at DESC, q.id DESC`,
    [email],
  )
  return rows.map<QuoteDraft>(({ id, created_at, request, productName }) => ({
    id,
    savedAt: created_at.toISOString(),
    values: {
      productType: request.productType,
      quantity: request.quantity == null ? '' : String(request.quantity),
      deadline: request.deadline,
      budget: request.budget,
      customization: request.customization,
      name: request.name,
      organization: request.organization,
      email: request.email,
      phone: request.phone,
    },
    targetPrice:
      request.targetUnitPrice == null ? '' : String(request.targetUnitPrice),
    productId: request.productId ?? null,
    productName:
      productName ?? null,
  }))
}

export async function getArtisanInvitations(email: string) {
  const { rows } = await database().query<
    Omit<
      ArtisanInvitation,
      keyof QuoteReceipt | 'customization' | 'targetUnitPrice'
    > & {
      id: string
      request: QuoteInput & { targetUnitPrice: number }
    }
  >(
    `SELECT q.id, q.request,
       CASE WHEN part.state <> 'proposed' THEN part.state ELSE q.flow_state END AS state,
       (COALESCE(q.accepted_invitation_id = i.id, FALSE) OR COALESCE(part.state<>'proposed',FALSE)) AS selected,
       CASE WHEN part.state<>'proposed' THEN part.quantity END AS "allocatedQuantity",
       (q.request->>'quantity')::int AS "totalQuantity",
       i.response, CASE WHEN part.state<>'proposed' THEN part.unit_price ELSE i.unit_price END AS "unitPrice",
       to_char(CASE WHEN part.state<>'proposed' THEN part.completion_date ELSE i.completion_date END, 'YYYY-MM-DD') AS "completionDate",
       i.hidden, i.version, p.name AS "productName",
       CASE WHEN part.state<>'proposed' THEN ${progressJson('p.invitation_id = i.id')}
         WHEN q.accepted_invitation_id = i.id THEN ${PROGRESS} ELSE '[]'::jsonb END AS progress
     FROM quote_invitations i JOIN quotes q ON q.id = i.quote_id
     LEFT JOIN quote_assignments part ON part.quote_id=i.quote_id AND part.invitation_id=i.id
     LEFT JOIN artisan_products p ON p.id::text = q.request->>'productId'
     WHERE i.artisan_email = $1 ORDER BY q.created_at DESC, q.id DESC`,
    [email],
  )
  return rows.map<ArtisanInvitation>(
    ({ id, request, productName, ...invitation }) => ({
      ...receipt(id, request),
      ...invitation,
      quantity: invitation.allocatedQuantity ?? request.quantity,
      customization: request.customization,
      targetUnitPrice: request.targetUnitPrice,
      productName:
        productName ?? null,
    }),
  )
}

export async function getArtisanQuotes(workshopId: string) {
  const { rows } = await database().query<
    QuoteRow & { reply: QuoteReply | null; productName: string | null }
  >(
    `SELECT q.id, q.request, q.status, q.allocations, p.name AS "productName",
       (SELECT to_jsonb(reply) FROM (
         SELECT ${REPLY_FIELDS} FROM artisan_quote_replies r
         JOIN artisan_workshops w ON w.id = r.workshop_id
         WHERE r.quote_id = q.id AND r.workshop_id = $1
       ) reply) AS reply
     FROM quotes q LEFT JOIN artisan_products p ON p.id::text = q.request->>'productId'
     WHERE q.allocations @> $2::jsonb ORDER BY q.created_at DESC, q.id DESC`,
    [workshopId, JSON.stringify([{ workshopId }])],
  )
  return rows.map<ArtisanQuote>((row) => ({
    ...receipt(row.id, row.request),
    status: row.status,
    budget: row.request.budget,
    customization: row.request.customization,
    productName:
      row.productName ?? null,
    allocatedQuantity: row.allocations.find(
      (item) => item.workshopId === workshopId,
    )!.quantity,
    reply: row.reply,
  }))
}

export async function updateQuote(value: unknown) {
  if (!record(value)) return 400
  const { id, status, allocations, version } = value
  if (
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    typeof status !== 'string' ||
    !Object.hasOwn(QUOTE_STATUSES, status) ||
    !Array.isArray(allocations) ||
    typeof version !== 'number' ||
    !Number.isSafeInteger(version) ||
    version < 0
  )
    return 400

  const seen = new Set<string>()
  const updated: Array<QuoteAllocation> = []
  let total = 0
  for (const entry of allocations as Array<unknown>) {
    if (
      !record(entry) ||
      typeof entry.workshopId !== 'string' ||
      !entry.workshopId ||
      entry.workshopId.length > 64 ||
      seen.has(entry.workshopId) ||
      typeof entry.quantity !== 'number' ||
      !Number.isSafeInteger(entry.quantity) ||
      entry.quantity < 1 ||
      entry.quantity > 1_000_000
    )
      return 400
    seen.add(entry.workshopId)
    total += entry.quantity
    updated.push({ workshopId: entry.workshopId, quantity: entry.quantity })
  }

  const db = database()
  const { rows } = await db.query<
    Pick<QuoteRow, 'request' | 'version' | 'allocations'>
  >(
    'SELECT request, version, allocations FROM quotes WHERE id = $1 AND flow_state IS NULL',
    [id],
  )
  const current = rows.at(0)
  if (!current) return 404
  if (current.version !== version) return 409
  if (total > current.request.quantity) return 422
  const currentQuantities = new Map(
    current.allocations.map(({ workshopId, quantity }) => [
      workshopId,
      quantity,
    ]),
  )
  const increased = updated
    .filter(
      ({ workshopId, quantity }) =>
        quantity > (currentQuantities.get(workshopId) ?? 0),
    )
    .map(({ workshopId }) => workshopId)
  if (increased.length) {
    const approved = await db.query(
      `SELECT w.id FROM artisan_workshops w
       JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
       WHERE w.id::text = ANY($1::text[])`,
      [increased],
    )
    if (approved.rowCount !== increased.length) return 409
  }
  const result = await db.query(
    `UPDATE quotes SET
       delivered_at = CASE WHEN $1 = 'completed' AND status <> 'completed' THEN CURRENT_TIMESTAMP
         WHEN $1 = 'completed' THEN delivered_at ELSE NULL END,
       status = $1, allocations = $2, version = version + 1
     WHERE id = $3 AND version = $4`,
    [status, JSON.stringify(updated), id, version],
  )
  return result.rowCount ? 200 : 409
}
