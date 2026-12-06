import type { AccountRole, ArtisanStatus } from './account'

/** Quản trị tài khoản: kiểu dữ liệu và nhãn dùng chung cho máy chủ và giao diện. */

export const ACCOUNT_ROLES: Record<AccountRole, string> = {
  admin: 'Quản trị',
  artisan: 'Nghệ nhân',
  customer: 'Khách hàng',
}

export const ACCOUNT_STATES = {
  active: 'Đang hoạt động',
  disabled: 'Đã khóa',
  pending: 'Nghệ nhân chờ duyệt',
} as const
export type AccountState = keyof typeof ACCOUNT_STATES

export const ACCOUNT_PAGE_SIZE = 25

export interface AccountQuery {
  page: number
  q: string
  role: AccountRole | null
  state: AccountState | null
}

export interface ManagedAccount {
  email: string
  displayName: string | null
  role: AccountRole
  artisanStatus: ArtisanStatus | null
  createdAt: string | null
  lastSignInAt: string | null
  disabledAt: string | null
  /** Số phiên đăng nhập còn hạn. */
  sessions: number
  workshopName: string | null
  products: number
  /** Số yêu cầu báo giá đã gửi (không tính bản nháp). */
  quotes: number
}

export interface AccountList {
  accounts: Array<ManagedAccount>
  total: number
  page: number
  pages: number
  counts: Record<AccountRole | 'disabled', number>
}

export const AUDIT_ACTIONS = {
  'lock-account': 'Khóa tài khoản',
  'unlock-account': 'Mở khóa tài khoản',
  'revoke-sessions': 'Đăng xuất mọi phiên',
  'reset-password': 'Đặt lại mật khẩu',
  'change-password': 'Đổi mật khẩu',
  'grant-admin': 'Cấp quyền quản trị',
  'revoke-admin': 'Thu quyền quản trị',
  'create-admin': 'Tạo tài khoản quản trị',
  'review-artisan': 'Duyệt hộ gia đình',
  'save-notice': 'Lưu tin cộng đồng',
  'hide-product': 'Ẩn sản phẩm',
  'show-product': 'Bỏ ẩn sản phẩm',
  'hide-workshop': 'Ẩn xưởng',
  'show-workshop': 'Bỏ ẩn xưởng',
  'save-settings': 'Lưu cài đặt danh mục',
  'allocate-quote': 'Phân bổ đơn nhiều xưởng',
} as const
export type AuditAction = keyof typeof AUDIT_ACTIONS

export interface AuditEntry {
  id: string
  actor: string
  action: AuditAction
  target: string | null
  detail: string
  createdAt: string
}

/** Thao tác trên một tài khoản từ trang quản trị. */
export const ACCOUNT_OPERATIONS = [
  'lock',
  'unlock',
  'revoke-sessions',
  'reset-password',
  'grant-admin',
  'revoke-admin',
] as const
export type AccountOperation = (typeof ACCOUNT_OPERATIONS)[number]
