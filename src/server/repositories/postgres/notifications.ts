import { normalizeMessage } from '../contract'
import type { DatabaseSession } from '../../db'
import type {
  AppNotification,
  NotificationMessage,
  NotificationRepository,
} from '../contract'

export class PostgresNotificationRepository implements NotificationRepository {
  constructor(private readonly db: DatabaseSession) {}

  async add(email: string, message: NotificationMessage) {
    const { kind, title, body, link } = normalizeMessage(message)
    await this.db.query(
      `INSERT INTO notifications (id, account_email, kind, title, body, link)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [crypto.randomUUID(), email, kind, title, body, link],
    )
  }

  async addMany(emails: Array<string>, message: NotificationMessage) {
    if (!emails.length) return
    const { kind, title, body, link } = normalizeMessage(message)
    await this.db.query(
      `INSERT INTO notifications (id, account_email, kind, title, body, link)
       SELECT gen_random_uuid(), email, $2, $3, $4, $5 FROM unnest($1::text[]) AS email`,
      [emails, kind, title, body, link],
    )
  }

  async listFor(email: string, limit: number) {
    const { rows } = await this.db.query<AppNotification>(
      `SELECT id, kind, title, body, link, read_at IS NOT NULL AS read,
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt"
       FROM notifications WHERE account_email = $1
       ORDER BY created_at DESC, id DESC LIMIT $2`,
      [email, limit],
    )
    return rows
  }

  async countUnread(email: string) {
    const { rows } = await this.db.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM notifications WHERE account_email = $1 AND read_at IS NULL',
      [email],
    )
    return rows[0].count
  }

  async markAllRead(email: string) {
    await this.db.query(
      'UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE account_email = $1 AND read_at IS NULL',
      [email],
    )
  }
}
