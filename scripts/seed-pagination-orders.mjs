import { createHash } from 'node:crypto'

const WORK_STATES = Array.from({ length: 7 }, () => [
  'in-production',
  'delivered',
]).flat()
const RETAIL_STATES = [
  'placed',
  'confirmed',
  'declined',
  'cancelled',
  ...WORK_STATES,
]
const QUOTE_STATES = ['sent', 'bidding', 'accepted', 'declined', ...WORK_STATES]

function fixtureId(kind, index) {
  const hex = createHash('sha256')
    .update(`vcraft-demo-pagination:${kind}:${index}`)
    .digest('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** Đơn và yêu cầu thử chỉ gắn với tài khoản mẫu. ID cố định để có thể chạy lại. */
export async function seedPaginationOrders(
  client,
  { buyer, artisan, day, daysAgo },
) {
  const { rows } = await client.query(
    `SELECT w.id AS workshop_id, a.display_name AS artisan_name,
       b.display_name AS buyer_name, p.id AS product_id, p.name, p.price,
       p.photo_url, p.product_type
     FROM accounts a JOIN artisan_workshops w ON w.account_email = a.email
     JOIN artisan_products p ON p.workshop_id = w.id
     JOIN accounts b ON b.email = $1 AND b.role = 'customer' AND b.disabled_at IS NULL
     WHERE a.email = $2 AND a.role = 'artisan' AND a.artisan_status = 'approved'
       AND a.disabled_at IS NULL AND p.product_type IS NOT NULL
     ORDER BY p.hidden, p.created_at, p.id LIMIT 1`,
    [buyer, artisan],
  )
  const product = rows.at(0)
  if (!product)
    throw new Error(
      'Không tìm thấy tài khoản hoặc sản phẩm mẫu để thử phân trang.',
    )

  const contact = {
    name: product.buyer_name ?? 'Khách thử vCraft',
    phone: '0900000000',
    address: 'Bát Tràng, Hà Nội (địa chỉ thử)',
  }
  let retail = 0
  for (const [index, state] of RETAIL_STATES.entries()) {
    const date = state === 'delivered' ? day(-index) : day(20 + index)
    const result = await client.query(
      `INSERT INTO retail_orders (id, buyer_email, workshop_id, product_id, product_name,
         photo_url, unit_price, quantity, contact, status, completion_date, decline_reason,
         created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13)
       ON CONFLICT (id) DO NOTHING`,
      [
        fixtureId('retail', index),
        buyer,
        product.workshop_id,
        product.product_id,
        product.name,
        product.photo_url,
        product.price,
        (index % 4) + 1,
        { ...contact, note: `Đơn thử phân trang ${index + 1}` },
        state,
        ['placed', 'declined', 'cancelled'].includes(state) ? null : date,
        state === 'declined' ? 'Xưởng chưa có hàng (đơn thử)' : null,
        daysAgo(index + 1),
      ],
    )
    retail += result.rowCount ?? 0
  }

  let wholesale = 0
  for (const [index, state] of QUOTE_STATES.entries()) {
    const id = fixtureId('quote', index)
    const invitationId = fixtureId('invitation', index)
    const selected = ['accepted', 'in-production', 'delivered'].includes(state)
    const response =
      selected || state === 'bidding'
        ? 'offered'
        : state === 'declined'
          ? 'declined'
          : 'pending'
    const date = state === 'delivered' ? day(-index) : day(20 + index)
    const result = await client.query(
      `INSERT INTO quotes (id, buyer_email, request, flow_state, created_at)
       VALUES ($1, $2, $3, 'sent', $4) ON CONFLICT (id) DO NOTHING`,
      [
        id,
        buyer,
        {
          productType: product.product_type,
          productId: product.product_id,
          quantity: 50 + index * 10,
          deadline: date,
          budget: 'Chưa xác định',
          customization: `Yêu cầu thử phân trang ${index + 1}`,
          name: contact.name,
          organization: '',
          email: buyer,
          phone: contact.phone,
          targetUnitPrice: product.price,
        },
        daysAgo(index + 2),
      ],
    )
    if (!result.rowCount) continue

    await client.query(
      `INSERT INTO quote_invitations (quote_id, id, artisan_email, artisan_name,
         response, unit_price, completion_date, version, responded_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        invitationId,
        artisan,
        product.artisan_name ?? 'Nghệ nhân thử vCraft',
        response,
        response === 'offered' ? product.price : null,
        response === 'offered' ? date : null,
        response === 'pending' ? 0 : 1,
        response === 'pending' ? null : daysAgo(index + 1),
      ],
    )
    if (selected || state === 'bidding') {
      await client.query(
        'UPDATE quotes SET flow_state = $2, accepted_invitation_id = $3 WHERE id = $1',
        [id, state, selected ? invitationId : null],
      )
    }
    wholesale++
  }

  return { retail, wholesale }
}
