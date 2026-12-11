import { repositories } from './repositories'
import type { DatabaseSession } from './db'

export type { AppNotification } from './repositories'

/** Số thông báo mới nhất hiện ở chuông thông báo. */
const BELL_SIZE = 30

/**
 * Gửi một thông báo trong ứng dụng tới tài khoản `email`. `db` thường là giao
 * dịch đang chạy, để thông báo chỉ được lưu khi thao tác chính thành công.
 */
export async function notify(
  db: DatabaseSession,
  email: string,
  kind: string,
  title: string,
  body = '',
  link: string | null = null,
) {
  await repositories(db).notifications.add(email, { kind, title, body, link })
}

/** Gửi cùng một thông báo tới nhiều tài khoản. */
export async function notifyMany(
  db: DatabaseSession,
  emails: Array<string>,
  kind: string,
  title: string,
  body = '',
  link: string | null = null,
) {
  await repositories(db).notifications.addMany(emails, {
    kind,
    title,
    body,
    link,
  })
}

export async function getNotifications(email: string) {
  const { notifications } = repositories()
  const [items, unread] = await Promise.all([
    notifications.listFor(email, BELL_SIZE),
    notifications.countUnread(email),
  ])
  return { items, unread }
}

export async function markNotificationsRead(email: string) {
  await repositories().notifications.markAllRead(email)
}
