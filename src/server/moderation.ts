import { ARTISAN_STATUSES } from '#/lib/account'
import { withTransaction } from './db'
import { cleanText, record } from './http'
import { notify } from './notifications'

export async function reviewArtisan(value: unknown) {
  if (!record(value)) return 400
  const { status, previousStatus } = value
  const email = cleanText(value.email, 1, 254)
  if (
    !email ||
    (status !== 'approved' && status !== 'rejected') ||
    typeof previousStatus !== 'string' ||
    !Object.hasOwn(ARTISAN_STATUSES, previousStatus)
  )
    return 400

  return withTransaction(async (client) => {
    const result = await client.query(
      `UPDATE accounts SET artisan_status = $2
       WHERE email = $1 AND role = 'artisan' AND artisan_status = $3`,
      [email, status, previousStatus],
    )
    if (!result.rowCount) return 409
    await notify(
      client,
      email,
      'artisan-review',
      status === 'approved'
        ? 'Tài khoản xưởng đã được duyệt'
        : 'Tài khoản xưởng chưa được chấp thuận',
      status === 'approved'
        ? 'Lưu hồ sơ xưởng, tạo lô sản xuất và đăng sản phẩm để bắt đầu nhận yêu cầu báo giá'
        : 'Liên hệ Hội làng nghề nếu cần xác minh lại thông tin hộ gia đình',
      '/artisan',
    )
    return 200
  })
}
