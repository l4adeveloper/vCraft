import { createHash, randomBytes } from 'node:crypto'
import {
  getCookie,
  getRequestIP,
  setCookie,
} from '@tanstack/react-start/server'
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from '#/lib/account'
import { audit } from './account-admin'
import { database, UniqueConstraintError, withTransaction } from './db'
import { notifyMany } from './notifications'
import { hashPassword, verifyPassword } from './password'
import type { AccountRole, ArtisanStatus, SignupRole } from '#/lib/account'
import type { DatabaseSession } from './db'

const SECURE = process.env.NODE_ENV === 'production'
const COOKIE = SECURE ? '__Host-vcraft_session' : 'vcraft_session'
const MAX_AGE = 8 * 60 * 60
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: SECURE,
  sameSite: 'strict',
  path: '/',
} as const
const WINDOW_MS = 10 * 60_000
const MAX_ATTEMPTS = 12
const attempts = new Map<string, { count: number; until: number }>()
let nextCleanup = 0
let verifying = 0

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function currentToken() {
  const token = getCookie(COOKIE)
  return token && /^[a-f0-9]{64}$/.test(token) ? hashToken(token) : undefined
}

type Account = {
  email: string
  displayName: string | null
  role: AccountRole
  artisanStatus: ArtisanStatus | null
}

export async function currentAccount() {
  const token = currentToken()
  if (!token) return null
  const { rows } = await database().query<Account>(
    `SELECT accounts.email, accounts.display_name AS "displayName", accounts.role,
            accounts.artisan_status AS "artisanStatus"
     FROM accounts JOIN sessions ON sessions.account_email = accounts.email
     WHERE token_hash = $1 AND expires_at > CURRENT_TIMESTAMP
       AND accounts.disabled_at IS NULL`,
    [token],
  )
  return rows.at(0) ?? null
}

export async function currentAdmin() {
  const account = await currentAccount()
  return account?.role === 'admin'
    ? { email: account.email, displayName: account.displayName }
    : null
}

function beginPasswordAttempt(attemptKey = getRequestIP() ?? 'unknown') {
  const now = Date.now()

  if (now >= nextCleanup) {
    for (const [key, attempt] of attempts) {
      if (attempt.until <= now) attempts.delete(key)
    }
    nextCleanup = now + WINDOW_MS
  }
  const current = attempts.get(attemptKey)
  const attempt =
    current && current.until > now
      ? current
      : { count: 0, until: now + WINDOW_MS }
  if (attempt.count >= MAX_ATTEMPTS || verifying >= 2) return null
  attempt.count += 1
  attempts.set(attemptKey, attempt)

  verifying += 1
  return attemptKey
}

async function issueSession(client: DatabaseSession, email: string) {
  const old = currentToken()
  if (old)
    await client.query('DELETE FROM sessions WHERE token_hash = $1', [old])
  await client.query(
    'DELETE FROM sessions WHERE expires_at <= CURRENT_TIMESTAMP',
  )

  const token = randomBytes(32).toString('hex')
  await client.query(
    `INSERT INTO sessions (token_hash, account_email, expires_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP + ($3::integer * interval '1 second'))`,
    [hashToken(token), email, MAX_AGE],
  )
  return token
}

function setSessionCookie(token: string) {
  setCookie(COOKIE, token, { ...COOKIE_OPTIONS, maxAge: MAX_AGE })
}

export async function signIn(email: string, password: string) {
  const ip = beginPasswordAttempt()
  if (!ip) return 'limited'

  let hash: string | undefined
  try {
    const { rows } = await database().query<{ password_hash: string }>(
      'SELECT password_hash FROM accounts WHERE email = $1',
      [email],
    )
    hash = rows.at(0)?.password_hash
    if (!(await verifyPassword(password, hash))) return 'invalid'
  } finally {
    verifying -= 1
  }

  const session = await withTransaction(async (client) => {
    // Keep the account locked until its new session has been stored.
    const { rows } = await client.query<
      Pick<Account, 'role'> & { disabled: boolean }
    >(
      `SELECT role, disabled_at IS NOT NULL AS disabled FROM accounts
       WHERE email = $1 AND password_hash = $2 FOR UPDATE`,
      [email, hash],
    )
    const account = rows.at(0)
    if (!account) return null
    // Mật khẩu đúng nhưng tài khoản bị Ban quản lý khóa: báo rõ để người dùng liên hệ.
    if (account.disabled) return 'disabled' as const
    await client.query(
      'UPDATE accounts SET last_sign_in_at = CURRENT_TIMESTAMP WHERE email = $1',
      [email],
    )
    return { role: account.role, token: await issueSession(client, email) }
  })
  if (!session) return 'invalid'
  if (session === 'disabled') {
    attempts.delete(ip)
    return 'disabled'
  }

  attempts.delete(ip)
  setSessionCookie(session.token)
  return session.role
}

export function isCurrentPassword(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    Buffer.byteLength(value) <= PASSWORD_MAX_BYTES
  )
}

export function isNewPassword(value: unknown): value is string {
  return (
    isCurrentPassword(value) &&
    [...value].length >= PASSWORD_MIN_LENGTH &&
    !/[\r\n]|\p{Surrogate}/u.test(value)
  )
}

type CredentialChange =
  | { kind: 'password'; newPassword: string }
  | { kind: 'email'; newEmail: string; displayName: string }

async function changeCredentials(
  email: string,
  role: AccountRole,
  currentPassword: string,
  change: CredentialChange,
) {
  const token = currentToken()
  if (!token) return 'forbidden'
  const attempt = beginPasswordAttempt(`credentials:${email}`)
  if (!attempt) return 'limited'

  let previousHash: string
  let newHash: string | null
  try {
    const { rows } = await database().query<{ password_hash: string }>(
      `SELECT password_hash FROM accounts
       WHERE email = $1 AND role = $2 AND disabled_at IS NULL`,
      [email, role],
    )
    const account = rows.at(0)
    if (!account) return 'forbidden'
    previousHash = account.password_hash
    if (!(await verifyPassword(currentPassword, previousHash)))
      return 'incorrect-password'
    newHash =
      change.kind === 'password' ? await hashPassword(change.newPassword) : null
  } finally {
    verifying -= 1
  }

  const result = await withTransaction(async (client) => {
    const account = await client.query(
      `SELECT 1 FROM accounts WHERE email = $1 AND password_hash = $2
       AND role = $3 AND disabled_at IS NULL FOR UPDATE`,
      [email, previousHash, role],
    )
    if (!account.rowCount) return { status: 'conflict' } as const
    const session = await client.query(
      `SELECT 1 FROM sessions WHERE token_hash = $1 AND account_email = $2
       AND expires_at > CURRENT_TIMESTAMP FOR UPDATE`,
      [token, email],
    )
    if (!session.rowCount) return { status: 'forbidden' } as const

    let sessionEmail = email
    if (change.kind === 'email') {
      await client.query(
        'UPDATE accounts SET email = $2, display_name = $3 WHERE email = $1',
        [email, change.newEmail, change.displayName],
      )
      sessionEmail = change.newEmail
    } else {
      await client.query(
        'UPDATE accounts SET password_hash = $2 WHERE email = $1',
        [email, newHash],
      )
      if (role === 'admin') await audit(client, email, 'change-password', email)
    }
    await client.query('DELETE FROM sessions WHERE account_email = $1', [
      sessionEmail,
    ])
    const newToken = await issueSession(client, sessionEmail)
    return { status: 'changed', token: newToken } as const
  })

  if (result.status === 'changed') {
    attempts.delete(attempt)
    setSessionCookie(result.token)
  }
  return result.status
}

export function changeAccountPassword(
  email: string,
  role: AccountRole,
  currentPassword: string,
  newPassword: string,
) {
  return changeCredentials(email, role, currentPassword, {
    kind: 'password',
    newPassword,
  })
}

export async function updateAccountProfile(
  email: string,
  role: SignupRole,
  newEmail: string,
  displayName: string,
  currentPassword: unknown,
) {
  if (newEmail !== email) {
    if (!isCurrentPassword(currentPassword)) return 'password-required'
    try {
      return await changeCredentials(email, role, currentPassword, {
        kind: 'email',
        newEmail,
        displayName,
      })
    } catch (error) {
      if (error instanceof UniqueConstraintError) return 'email-in-use'
      throw error
    }
  }

  const token = currentToken()
  if (!token) return 'forbidden'
  const result = await database().query(
    `UPDATE accounts SET display_name = $2
     WHERE email = $1 AND role = $4 AND disabled_at IS NULL
     AND EXISTS (SELECT 1 FROM sessions WHERE token_hash = $3
       AND account_email = accounts.email AND expires_at > CURRENT_TIMESTAMP)`,
    [email, displayName, token, role],
  )
  return result.rowCount ? 'changed' : 'forbidden'
}

export async function signUp(
  email: string,
  name: string,
  password: string,
  role: SignupRole,
) {
  if (beginPasswordAttempt() === null) return 'limited'

  let hash: string
  try {
    hash = await hashPassword(password)
  } finally {
    verifying -= 1
  }
  const token = await withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO accounts (email, display_name, password_hash, role, artisan_status)
       VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'artisan' THEN 'pending' END)
       ON CONFLICT (email) DO NOTHING`,
      [email, name, hash, role],
    )
    if (!inserted.rowCount) return null
    // Báo Ban quản lý có hộ mới cần xác minh.
    if (role === 'artisan') {
      const { rows } = await client.query<{ email: string }>(
        `SELECT email FROM accounts WHERE role = 'admin' AND disabled_at IS NULL`,
      )
      await notifyMany(
        client,
        rows.map((row) => row.email),
        'artisan-signup',
        `Hộ mới đăng ký: ${name}`,
        email,
        '/admin?tab=artisans',
      )
    }
    return await issueSession(client, email)
  })
  if (!token) return 'unavailable'
  setSessionCookie(token)
  return 'ok'
}

export async function signOut() {
  const token = currentToken()
  if (token)
    await database().query('DELETE FROM sessions WHERE token_hash = $1', [
      token,
    ])
  setCookie(COOKIE, '', { ...COOKIE_OPTIONS, maxAge: 0 })
}
