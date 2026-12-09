import { adminAction } from '#/lib/api'
import type { AccountOperation, ManagedAccount } from '#/lib/account-admin'

/** Kiểu, thông báo lỗi và lời gọi API dùng chung cho tab Tài khoản. */
export type Feedback = { text: string; error?: boolean }
/** Mật khẩu tạm vừa tạo: chỉ giữ trong bộ nhớ trang, mất khi tải lại. */
export type Issued = { email: string; password: string; reason: string }

export function failure(status: number) {
  if (status === 422)
    return 'Không thể thao tác trên tài khoản của chính bạn hoặc trên quản trị viên duy nhất còn hoạt động'
  if (status === 409)
    return 'Tài khoản đã thay đổi. Tải lại danh sách và thử lại'
  if (status === 404) return 'Không tìm thấy tài khoản'
  if (status === 403) return 'Phiên quản trị đã hết hạn hoặc bạn không có quyền'
  return 'Chưa thực hiện được. Vui lòng thử lại'
}

/** Gửi một thao tác quản trị; mật khẩu tạm (nếu có) nằm trong `body`. */
export async function post(action: string, data: Record<string, unknown>) {
  const response = await adminAction<{ password?: string }>(action, data)
  return { ok: response.ok, status: response.status, body: response.data }
}

export const OPERATION_CONFIRM: Partial<
  Record<AccountOperation, (account: ManagedAccount) => string>
> = {
  lock: (a) =>
    `Khóa ${a.email}? Tài khoản bị đăng xuất ngay và không đăng nhập được cho đến khi mở khóa`,
  'reset-password': (a) =>
    `Đặt lại mật khẩu cho ${a.email}? Mật khẩu cũ hết hiệu lực và mọi phiên bị đăng xuất`,
  'grant-admin': (a) =>
    `Cấp quyền quản trị cho ${a.email}? Tài khoản này sẽ xem và sửa được mọi dữ liệu quản trị`,
  'revoke-admin': (a) =>
    `Thu quyền quản trị của ${a.email}? Tài khoản trở thành khách hàng và bị đăng xuất`,
}
