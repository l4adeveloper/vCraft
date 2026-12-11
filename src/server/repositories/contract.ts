/**
 * Hợp đồng truy cập dữ liệu theo mô hình Repository.
 *
 * Nghiệp vụ chỉ làm việc với các interface ở đây, không viết SQL và không biết
 * dữ liệu nằm ở đâu. Mỗi kho dữ liệu có hai bản cài đặt:
 * - `postgres/`: dùng PostgreSQL qua `DatabaseSession`, chạy được cả trong giao dịch;
 * - `memory/`: giữ dữ liệu trong bộ nhớ, dùng cho kiểm thử và để chứng minh
 *   nghiệp vụ không phụ thuộc hệ quản trị CSDL.
 * Cùng một bộ kiểm thử (`tests/repositories.test.ts`) chạy trên cả hai bản.
 */
import type { WorkshopPage, WorkshopSummary } from '#/lib/artisan'

/** Thông báo trong ứng dụng, như người nhận thấy ở chuông thông báo. */
export interface AppNotification {
  id: string
  kind: string
  title: string
  body: string
  link: string | null
  /** Thời điểm tạo, ISO 8601 theo UTC, chính xác tới giây. */
  createdAt: string
  read: boolean
}

/** Nội dung một thông báo cần gửi. */
export interface NotificationMessage {
  kind: string
  title: string
  body?: string
  link?: string | null
}

export const NOTIFICATION_LIMITS = { title: 160, body: 400 } as const

/** Cắt nội dung về giới hạn lưu trữ; mọi bản cài đặt dùng chung quy tắc này. */
export function normalizeMessage(message: NotificationMessage) {
  return {
    kind: message.kind,
    title: message.title.slice(0, NOTIFICATION_LIMITS.title),
    body: (message.body ?? '').slice(0, NOTIFICATION_LIMITS.body),
    link: message.link ?? null,
  }
}

export interface NotificationRepository {
  add: (email: string, message: NotificationMessage) => Promise<void>
  addMany: (
    emails: Array<string>,
    message: NotificationMessage,
  ) => Promise<void>
  /** Thông báo mới nhất trước. */
  listFor: (email: string, limit: number) => Promise<Array<AppNotification>>
  countUnread: (email: string) => Promise<number>
  markAllRead: (email: string) => Promise<void>
}

/** Cấu hình hệ thống dạng khóa → giá trị JSON (danh mục, ngân sách…). */
export interface SettingRepository {
  get: <T>(key: string) => Promise<T | null>
  set: (key: string, value: unknown) => Promise<void>
}

/**
 * Danh bạ các hộ làm gốm hiện công khai. Hộ chỉ hiện khi chủ xưởng đã được duyệt,
 * tài khoản không bị khóa và Ban quản lý không ẩn xưởng; sản phẩm chỉ được đếm
 * và hiển thị khi không bị ẩn.
 */
export interface WorkshopRepository {
  /** Mọi hộ công khai, nhiều sản phẩm trước; `type` lọc theo loại sản phẩm. */
  listPublic: (type?: string) => Promise<Array<WorkshopSummary>>
  /** Trang riêng của một hộ; `null` khi không có hoặc không công khai. */
  findPublic: (id: string) => Promise<WorkshopPage | null>
}

/** Bộ kho dữ liệu dùng chung một kết nối hoặc một giao dịch. */
export interface Repositories {
  notifications: NotificationRepository
  settings: SettingRepository
  workshops: WorkshopRepository
}

/** Số sản phẩm và số lô tối đa trên trang riêng của một hộ. */
export const WORKSHOP_PAGE_LIMITS = { products: 60, batches: 12 } as const
