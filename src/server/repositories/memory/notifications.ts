import { normalizeMessage } from '../contract'
import type {
  AppNotification,
  NotificationMessage,
  NotificationRepository,
} from '../contract'
import type { MemoryStore, NotificationRecord } from './store'

const isoSeconds = (date: Date) => `${date.toISOString().slice(0, 19)}Z`

function toNotification(record: NotificationRecord): AppNotification {
  return {
    id: record.id,
    kind: record.kind,
    title: record.title,
    body: record.body,
    link: record.link,
    createdAt: isoSeconds(record.createdAt),
    read: record.readAt !== null,
  }
}

export class MemoryNotificationRepository implements NotificationRepository {
  constructor(private readonly store: MemoryStore) {}

  async add(email: string, message: NotificationMessage) {
    await this.addMany([email], message)
  }

  async addMany(emails: Array<string>, message: NotificationMessage) {
    const content = normalizeMessage(message)
    const createdAt = new Date()
    for (const email of emails) {
      if (!this.store.accounts.some((account) => account.email === email))
        throw new Error(`Không có tài khoản ${email}`)
      this.store.notifications.push({
        id: crypto.randomUUID(),
        email,
        ...content,
        createdAt,
        readAt: null,
      })
    }
  }

  async listFor(email: string, limit: number) {
    return this.store.notifications
      .filter((record) => record.email === email)
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          b.id.localeCompare(a.id),
      )
      .slice(0, limit)
      .map(toNotification)
  }

  async countUnread(email: string) {
    return this.store.notifications.filter(
      (record) => record.email === email && record.readAt === null,
    ).length
  }

  async markAllRead(email: string) {
    const now = new Date()
    for (const record of this.store.notifications)
      if (record.email === email && record.readAt === null) record.readAt = now
  }
}
