import { database } from './db'
import type { PoolClient } from 'pg'

type Queryable = Pick<PoolClient, 'query'>

export interface AppNotification {
  id: string
  kind: string
  title: string
  body: string
  link: string | null
  createdAt: string
  read: boolean
}

/** Gửi một thông báo trong ứng dụng tới tài khoản `email`. */
export async function notify(
  db: Queryable,
  email: string,
  kind: string,
  title: string,
  body = '',
  link: string | null = null,
) {
  await db.query(
    `INSERT INTO notifications (id, account_email, kind, title, body, link)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      crypto.randomUUID(),
      email,
      kind,
      title.slice(0, 160),
      body.slice(0, 400),
      link,
    ],
  )
}

/** Gửi cùng một thông báo tới nhiều tài khoản. */
export async function notifyMany(
  db: Queryable,
  emails: Array<string>,
  kind: string,
  title: string,
  body = '',
  link: string | null = null,
) {
  if (!emails.length) return
  await db.query(
    `INSERT INTO notifications (id, account_email, kind, title, body, link)
     SELECT gen_random_uuid(), email, $2, $3, $4, $5 FROM unnest($1::text[]) AS email`,
    [emails, kind, title.slice(0, 160), body.slice(0, 400), link],
  )
}

export async function getNotifications(email: string) {
  const { rows } = await database().query<AppNotification>(
    `SELECT id, kind, title, body, link, read_at IS NOT NULL AS read,
            to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt"
     FROM notifications WHERE account_email = $1
     ORDER BY created_at DESC LIMIT 30`,
    [email],
  )
  const unread = await database().query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM notifications WHERE account_email = $1 AND read_at IS NULL',
    [email],
  )
  return { items: rows, unread: unread.rows[0].count }
}

export async function markNotificationsRead(email: string) {
  await database().query(
    'UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE account_email = $1 AND read_at IS NULL',
    [email],
  )
}
