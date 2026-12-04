import { randomBytes } from 'node:crypto'
import {
  ACCOUNT_OPERATIONS,
  ACCOUNT_PAGE_SIZE,
  ACCOUNT_ROLES,
  ACCOUNT_STATES,
} from '#/lib/account-admin'
import { database, withTransaction } from './db'
import { cleanText, record } from './http'
import { hashPassword } from './password'
import type {
  AccountList,
  AccountOperation,
  AccountQuery,
  AccountState,
  AuditAction,
  AuditEntry,
  ManagedAccount,
} from '#/lib/account-admin'
import type { AccountRole } from '#/lib/account'
import type { PoolClient } from 'pg'

type Queryable = Pick<PoolClient, 'query'>

/** Ghi một dòng nhật ký quản trị. */
export async function audit(
  db: Queryable,
  actor: string,
  action: AuditAction,
  target: string | null,
  detail = '',
) {
  await db.query(
    `INSERT INTO admin_audit_log (actor_email, action, target, detail) VALUES ($1, $2, $3, $4)`,
    [actor, action, target, detail.slice(0, 300)],
  )
}

export function readAccountQuery(value: Record<string, unknown>): AccountQuery {
  return {
    page:
      typeof value.page === 'number' && Number.isSafeInteger(value.page)
        ? Math.max(1, value.page)
        : 1,
    q: typeof value.q === 'string' ? value.q.trim().slice(0, 120) : '',
    role:
      typeof value.role === 'string' && Object.hasOwn(ACCOUNT_ROLES, value.role)
        ? (value.role as AccountRole)
        : null,
    state:
      typeof value.state === 'string' &&
      Object.hasOwn(ACCOUNT_STATES, value.state)
        ? (value.state as AccountState)
        : null,
  }
}

export async function listAccounts(query: AccountQuery): Promise<AccountList> {
  const conditions: Array<string> = []
  const params: Array<string> = []
  if (query.q) {
    params.push(`%${query.q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`)
    conditions.push(
      `(a.email ILIKE $${params.length} OR a.display_name ILIKE $${params.length} OR w.name ILIKE $${params.length})`,
    )
  }
  if (query.role) {
    params.push(query.role)
    conditions.push(`a.role = $${params.length}`)
  }
  if (query.state === 'disabled') conditions.push('a.disabled_at IS NOT NULL')
  if (query.state === 'active') conditions.push('a.disabled_at IS NULL')
  if (query.state === 'pending')
    conditions.push(`a.role = 'artisan' AND a.artisan_status = 'pending'`)
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const db = database()
  const [count, totals] = await Promise.all([
    db.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM accounts a
       LEFT JOIN artisan_workshops w ON w.account_email = a.email ${where}`,
      params,
    ),
    db.query<AccountList['counts']>(
      `SELECT COUNT(*) FILTER (WHERE role = 'admin')::int AS admin,
              COUNT(*) FILTER (WHERE role = 'artisan')::int AS artisan,
              COUNT(*) FILTER (WHERE role = 'customer')::int AS customer,
              COUNT(*) FILTER (WHERE disabled_at IS NOT NULL)::int AS disabled
       FROM accounts`,
    ),
  ])
  const total = count.rows[0].total
  const pages = Math.max(1, Math.ceil(total / ACCOUNT_PAGE_SIZE))
  const page = Math.min(query.page, pages)
  const { rows } = await db.query<ManagedAccount>(
    `SELECT a.email, a.display_name AS "displayName", a.role,
            a.artisan_status AS "artisanStatus",
            to_char(a.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt",
            to_char(a.last_sign_in_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "lastSignInAt",
            to_char(a.disabled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "disabledAt",
            (SELECT COUNT(*)::int FROM sessions s
              WHERE s.account_email = a.email AND s.expires_at > CURRENT_TIMESTAMP) AS sessions,
            w.name AS "workshopName",
            (SELECT COUNT(*)::int FROM artisan_products p WHERE p.workshop_id = w.id) AS products,
            (SELECT COUNT(*)::int FROM quotes q
              WHERE q.buyer_email = a.email AND q.flow_state IS DISTINCT FROM 'draft') AS quotes
     FROM accounts a LEFT JOIN artisan_workshops w ON w.account_email = a.email
     ${where}
     ORDER BY a.disabled_at IS NOT NULL, CASE a.role WHEN 'admin' THEN 0 WHEN 'artisan' THEN 1 ELSE 2 END,
              a.display_name NULLS LAST, a.email
     LIMIT ${ACCOUNT_PAGE_SIZE} OFFSET ${(page - 1) * ACCOUNT_PAGE_SIZE}`,
    params,
  )
  return { accounts: rows, total, page, pages, counts: totals.rows[0] }
}

export async function getAuditLog(limit = 40) {
  const { rows } = await database().query<AuditEntry>(
    `SELECT id::text, actor_email AS actor, action, target, detail,
            to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt"
     FROM admin_audit_log ORDER BY created_at DESC, id DESC LIMIT $1`,
    [limit],
  )
  return rows
}

/** Mật khẩu tạm 20 ký tự, chỉ hiện một lần cho Ban quản lý. */
function temporaryPassword() {
  return randomBytes(15).toString('base64url')
}

type Result = { status: number; body?: Record<string, unknown> }

/**
 * Thao tác trên một tài khoản khác. Luôn giữ lại ít nhất một quản trị viên
 * đang hoạt động.
 */
export async function manageAccount(
  actor: string,
  value: unknown,
): Promise<Result> {
  if (!record(value)) return { status: 400 }
  const email = cleanText(value.email, 3, 254)?.toLowerCase()
  const operation = value.operation
  if (
    !email ||
    typeof operation !== 'string' ||
    !ACCOUNT_OPERATIONS.includes(operation as AccountOperation)
  )
    return { status: 400 }
  const op = operation as AccountOperation
  // Đổi mật khẩu hay quyền của chính mình thì dùng lệnh admin:create, không qua trang này.
  if (email === actor) return { status: 422 }

  const password = op === 'reset-password' ? temporaryPassword() : null
  const hash = password ? await hashPassword(password) : null

  return withTransaction(async (client) => {
    // Khóa các tài khoản quản trị đang hoạt động để hai thao tác song song
    // không cùng lúc gỡ hết quản trị viên.
    const admins = await client.query<{ email: string }>(
      `SELECT email FROM accounts WHERE role = 'admin' AND disabled_at IS NULL FOR UPDATE`,
    )
    const { rows } = await client.query<{
      role: AccountRole
      disabled: boolean
    }>(
      `SELECT role, disabled_at IS NOT NULL AS disabled FROM accounts WHERE email = $1 FOR UPDATE`,
      [email],
    )
    const target = rows.at(0)
    if (!target) return { status: 404 }
    const lastAdmin =
      target.role === 'admin' &&
      !target.disabled &&
      admins.rows.every((row) => row.email === email)

    switch (op) {
      case 'lock': {
        if (target.disabled) return { status: 409 }
        if (lastAdmin) return { status: 422 }
        await client.query(
          'UPDATE accounts SET disabled_at = CURRENT_TIMESTAMP WHERE email = $1',
          [email],
        )
        await client.query('DELETE FROM sessions WHERE account_email = $1', [
          email,
        ])
        await audit(client, actor, 'lock-account', email)
        return { status: 200 }
      }
      case 'unlock': {
        if (!target.disabled) return { status: 409 }
        await client.query(
          'UPDATE accounts SET disabled_at = NULL WHERE email = $1',
          [email],
        )
        await audit(client, actor, 'unlock-account', email)
        return { status: 200 }
      }
      case 'revoke-sessions': {
        const removed = await client.query(
          'DELETE FROM sessions WHERE account_email = $1',
          [email],
        )
        await audit(
          client,
          actor,
          'revoke-sessions',
          email,
          `${removed.rowCount ?? 0} phiên`,
        )
        return { status: 200 }
      }
      case 'reset-password': {
        await client.query(
          'UPDATE accounts SET password_hash = $2 WHERE email = $1',
          [email, hash],
        )
        await client.query('DELETE FROM sessions WHERE account_email = $1', [
          email,
        ])
        await audit(client, actor, 'reset-password', email)
        return { status: 200, body: { password } }
      }
      case 'grant-admin': {
        // Nghệ nhân có xưởng và sản phẩm gắn với vai trò; chỉ nâng tài khoản khách hàng.
        if (target.role !== 'customer') return { status: 409 }
        await client.query(
          `UPDATE accounts SET role = 'admin' WHERE email = $1`,
          [email],
        )
        await audit(client, actor, 'grant-admin', email)
        return { status: 200 }
      }
      case 'revoke-admin': {
        if (target.role !== 'admin') return { status: 409 }
        if (lastAdmin) return { status: 422 }
        await client.query(
          `UPDATE accounts SET role = 'customer' WHERE email = $1`,
          [email],
        )
        await client.query('DELETE FROM sessions WHERE account_email = $1', [
          email,
        ])
        await audit(client, actor, 'revoke-admin', email)
        return { status: 200 }
      }
    }
  })
}

/** Tạo tài khoản quản trị mới với mật khẩu tạm hiện một lần. */
export async function createAdminAccount(
  actor: string,
  value: unknown,
): Promise<Result> {
  if (!record(value)) return { status: 400 }
  const email = cleanText(value.email, 3, 254)?.toLowerCase()
  const name = cleanText(value.displayName ?? '', 0, 120)
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || name === null)
    return { status: 400 }
  const password = temporaryPassword()
  const hash = await hashPassword(password)
  return withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO accounts (email, display_name, password_hash, role)
       VALUES ($1, NULLIF($2, ''), $3, 'admin') ON CONFLICT (email) DO NOTHING`,
      [email, name, hash],
    )
    if (!inserted.rowCount) return { status: 409 }
    await audit(client, actor, 'create-admin', email, name)
    return { status: 200, body: { password } }
  })
}
