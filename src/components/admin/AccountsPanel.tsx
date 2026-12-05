import { useState } from 'react'
import { Link, useHydrated, useRouter } from '@tanstack/react-router'
import {
  ARTISAN_STATUSES,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_BYTES,
} from '#/lib/account'
import {
  ACCOUNT_ROLES,
  ACCOUNT_STATES,
  AUDIT_ACTIONS,
} from '#/lib/account-admin'
import { cx, formatDateTime, formatNumber } from '#/lib/format'
import type { AccountRole } from '#/lib/account'
import type {
  AccountList,
  AccountOperation,
  AccountState,
  AuditEntry,
  ManagedAccount,
} from '#/lib/account-admin'
import type { FormEvent } from 'react'

type Search = { q?: string; role?: AccountRole; state?: AccountState }
type Feedback = { text: string; error?: boolean }
/** Mật khẩu tạm vừa tạo: chỉ giữ trong bộ nhớ trang, mất khi tải lại. */
type Issued = { email: string; password: string; reason: string }

function failure(status: number) {
  if (status === 422)
    return 'Không thể thao tác trên tài khoản của chính bạn hoặc trên quản trị viên duy nhất còn hoạt động'
  if (status === 409)
    return 'Tài khoản đã thay đổi. Tải lại danh sách và thử lại'
  if (status === 404) return 'Không tìm thấy tài khoản'
  if (status === 403) return 'Phiên quản trị đã hết hạn hoặc bạn không có quyền'
  return 'Chưa thực hiện được. Vui lòng thử lại'
}

/** Gửi một thao tác quản trị; trả về nội dung phản hồi khi thành công. */
async function post(action: string, data: Record<string, unknown>) {
  const response = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, data }),
  })
  const body = (await response.json().catch(() => ({}))) as {
    password?: string
  }
  return { ok: response.ok, status: response.status, body }
}

const OPERATION_CONFIRM: Partial<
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

export function AccountsPanel({
  list,
  log,
  self,
  search,
}: {
  list: AccountList
  log: Array<AuditEntry>
  self: string
  search: Search
}) {
  const { accounts, total, page, pages, counts } = list
  const [issued, setIssued] = useState<Issued | null>(null)
  const [creating, setCreating] = useState(false)
  const filtered = Boolean(search.q || search.role || search.state)

  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>Tài khoản</h1>
          <p>
            {formatNumber(counts.admin)} quản trị ·{' '}
            {formatNumber(counts.artisan)} nghệ nhân ·{' '}
            {formatNumber(counts.customer)} khách hàng
            {counts.disabled > 0 &&
              ` · ${formatNumber(counts.disabled)} đã khóa`}
          </p>
        </div>
        <div className="dash-head__actions">
          <button
            type="button"
            className="dash-btn dash-btn--primary"
            aria-expanded={creating}
            onClick={() => setCreating((value) => !value)}
          >
            {creating ? 'Đóng' : 'Tạo tài khoản quản trị'}
          </button>
        </div>
      </header>

      {issued && (
        <IssuedPassword issued={issued} onDone={() => setIssued(null)} />
      )}
      {creating && (
        <CreateAdmin
          onCreated={(next) => {
            setIssued(next)
            setCreating(false)
          }}
        />
      )}

      <section className="dash-card" aria-labelledby="accounts-list-title">
        <h2 id="accounts-list-title" className="sr-only">
          Danh sách tài khoản
        </h2>
        <form className="accounts-filter" method="get" action="/admin">
          <input type="hidden" name="tab" value="accounts" />
          <label className="accounts-filter__search">
            <span className="sr-only">Tìm tài khoản</span>
            <input
              type="search"
              name="q"
              defaultValue={search.q ?? ''}
              placeholder="Tìm theo email, tên hoặc tên xưởng"
              autoComplete="off"
            />
          </label>
          <label>
            <span className="sr-only">Vai trò</span>
            <select name="role" defaultValue={search.role ?? ''}>
              <option value="">Mọi vai trò</option>
              {(Object.keys(ACCOUNT_ROLES) as Array<AccountRole>).map(
                (role) => (
                  <option key={role} value={role}>
                    {ACCOUNT_ROLES[role]}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            <span className="sr-only">Trạng thái</span>
            <select name="state" defaultValue={search.state ?? ''}>
              <option value="">Mọi trạng thái</option>
              {(Object.keys(ACCOUNT_STATES) as Array<AccountState>).map(
                (state) => (
                  <option key={state} value={state}>
                    {ACCOUNT_STATES[state]}
                  </option>
                ),
              )}
            </select>
          </label>
          <button type="submit" className="dash-btn dash-btn--ghost">
            Lọc
          </button>
          {filtered && (
            <Link
              to="/admin"
              search={{ tab: 'accounts' }}
              preload={false}
              className="accounts-filter__clear"
            >
              Bỏ lọc
            </Link>
          )}
        </form>
        <p className="accounts-count" role="status">
          {filtered
            ? `${formatNumber(total)} tài khoản khớp bộ lọc`
            : `${formatNumber(total)} tài khoản`}
        </p>

        {accounts.length ? (
          <ul className="accounts-list">
            {accounts.map((account) => (
              <AccountRow
                key={account.email}
                account={account}
                self={account.email === self}
                onIssued={setIssued}
              />
            ))}
          </ul>
        ) : (
          <p className="dash-empty">Không có tài khoản nào khớp bộ lọc</p>
        )}

        {pages > 1 && (
          <nav className="admin-pages" aria-label="Phân trang tài khoản">
            {page > 1 && (
              <Link
                to="/admin"
                search={{ tab: 'accounts', ...search, page: page - 1 }}
                preload={false}
              >
                Trang trước
              </Link>
            )}
            <span>
              Trang {page}/{pages}
            </span>
            {page < pages && (
              <Link
                to="/admin"
                search={{ tab: 'accounts', ...search, page: page + 1 }}
                preload={false}
              >
                Trang sau
              </Link>
            )}
          </nav>
        )}
      </section>

      <AuditLog log={log} />
    </div>
  )
}

function roleLine(account: ManagedAccount) {
  if (account.role === 'artisan') {
    const parts = [
      account.workshopName ?? 'Chưa có hồ sơ xưởng',
      account.workshopName && `${formatNumber(account.products)} sản phẩm`,
    ]
    return parts.filter(Boolean).join(' · ')
  }
  if (account.role === 'customer')
    return `${formatNumber(account.quotes)} yêu cầu báo giá đã gửi`
  return 'Truy cập toàn bộ trang quản trị'
}

function AccountRow({
  account,
  self,
  onIssued,
}: {
  account: ManagedAccount
  self: boolean
  onIssued: (issued: Issued) => void
}) {
  const hydrated = useHydrated()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const disabled = Boolean(account.disabledAt)

  async function run(operation: AccountOperation, success: string) {
    const question = OPERATION_CONFIRM[operation]?.(account)
    if (question && !window.confirm(question)) return
    setBusy(true)
    setFeedback(null)
    try {
      const result = await post('manage-account', {
        email: account.email,
        operation,
      })
      if (!result.ok) {
        setFeedback({ text: failure(result.status), error: true })
        return
      }
      if (result.body.password) {
        onIssued({
          email: account.email,
          password: result.body.password,
          reason: 'Mật khẩu mới',
        })
      }
      setFeedback({ text: success })
      await router.invalidate()
    } catch {
      setFeedback({ text: 'Không thể kết nối. Vui lòng thử lại', error: true })
    } finally {
      setBusy(false)
    }
  }

  const status = disabled
    ? { label: 'Đã khóa', tone: 'locked' }
    : account.role === 'artisan' && account.artisanStatus !== 'approved'
      ? {
          label: ARTISAN_STATUSES[account.artisanStatus ?? 'pending'],
          tone: 'pending',
        }
      : { label: 'Hoạt động', tone: 'active' }

  return (
    <li className={cx('account-row', disabled && 'is-locked')}>
      <div className="account-row__who">
        <span className="dash-avatar" aria-hidden="true">
          {(account.displayName ?? account.email).slice(0, 1).toUpperCase()}
        </span>
        <div>
          <h3>
            {account.displayName ?? account.email}
            {self && <span className="account-row__self"> (bạn)</span>}
          </h3>
          <p>{account.displayName ? account.email : null}</p>
        </div>
      </div>
      <div className="account-row__tags">
        <span className={`account-chip account-chip--${account.role}`}>
          {ACCOUNT_ROLES[account.role]}
        </span>
        <span className={`account-chip account-chip--${status.tone}`}>
          {status.label}
        </span>
      </div>
      <dl className="account-row__facts">
        <div>
          <dt>Đăng nhập gần nhất</dt>
          <dd>
            {account.lastSignInAt
              ? formatDateTime(account.lastSignInAt)
              : 'Chưa ghi nhận'}
          </dd>
        </div>
        <div>
          <dt>Phiên đang mở</dt>
          <dd>{formatNumber(account.sessions)}</dd>
        </div>
        <div>
          <dt>Hoạt động</dt>
          <dd>{roleLine(account)}</dd>
        </div>
        <div>
          <dt>{disabled ? 'Khóa lúc' : 'Tạo lúc'}</dt>
          <dd>
            {disabled && account.disabledAt
              ? formatDateTime(account.disabledAt)
              : account.createdAt
                ? formatDateTime(account.createdAt)
                : 'Trước khi ghi nhận'}
          </dd>
        </div>
      </dl>
      {self ? (
        <ChangeOwnPassword />
      ) : (
        <div className="account-row__actions">
          {disabled ? (
            <button
              type="button"
              className="dash-btn dash-btn--ghost"
              disabled={!hydrated || busy}
              onClick={() => void run('unlock', 'Đã mở khóa')}
            >
              Mở khóa
            </button>
          ) : (
            <button
              type="button"
              className="dash-btn dash-btn--ghost account-btn--danger"
              disabled={!hydrated || busy}
              onClick={() => void run('lock', 'Đã khóa tài khoản')}
            >
              Khóa
            </button>
          )}
          <button
            type="button"
            className="dash-btn dash-btn--ghost"
            disabled={!hydrated || busy}
            onClick={() => void run('reset-password', 'Đã đặt lại mật khẩu')}
          >
            Đặt lại mật khẩu
          </button>
          {account.sessions > 0 && (
            <button
              type="button"
              className="dash-btn dash-btn--ghost"
              disabled={!hydrated || busy}
              onClick={() =>
                void run('revoke-sessions', 'Đã đăng xuất mọi phiên')
              }
            >
              Đăng xuất mọi phiên
            </button>
          )}
          {account.role === 'customer' && !disabled && (
            <button
              type="button"
              className="dash-btn dash-btn--ghost"
              disabled={!hydrated || busy}
              onClick={() => void run('grant-admin', 'Đã cấp quyền quản trị')}
            >
              Cấp quyền quản trị
            </button>
          )}
          {account.role === 'admin' && (
            <button
              type="button"
              className="dash-btn dash-btn--ghost"
              disabled={!hydrated || busy}
              onClick={() => void run('revoke-admin', 'Đã thu quyền quản trị')}
            >
              Thu quyền quản trị
            </button>
          )}
        </div>
      )}
      {(busy || feedback) && (
        <p
          className={cx(
            'account-row__feedback',
            feedback?.error && 'form-alert',
          )}
          role={feedback?.error ? 'alert' : 'status'}
        >
          {busy ? 'Đang thực hiện…' : feedback?.text}
        </p>
      )}
    </li>
  )
}

function ChangeOwnPassword() {
  const hydrated = useHydrated()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  function toggle() {
    setOpen(!open)
    setFeedback(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const currentPassword = String(fields.get('currentPassword') ?? '')
    const newPassword = String(fields.get('newPassword') ?? '')
    if (newPassword !== fields.get('confirmPassword')) {
      setFeedback({ text: 'Mật khẩu mới chưa khớp', error: true })
      return
    }

    setBusy(true)
    setFeedback(null)
    try {
      const result = await post('change-password', {
        currentPassword,
        newPassword,
      })
      if (!result.ok) {
        const errors: Partial<Record<number, string>> = {
          400: `Mật khẩu mới cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự và tối đa ${PASSWORD_MAX_BYTES} byte. Kiểm tra cả mật khẩu hiện tại và thử lại`,
          401: 'Mật khẩu hiện tại không đúng',
          429: 'Có quá nhiều lần thử. Vui lòng đợi rồi thử lại',
        }
        setFeedback({
          text: errors[result.status] ?? failure(result.status),
          error: true,
        })
        return
      }
      setOpen(false)
      setFeedback({ text: 'Đã đổi mật khẩu và đăng xuất các phiên khác' })
    } catch {
      setFeedback({ text: 'Không thể kết nối. Vui lòng thử lại', error: true })
      return
    } finally {
      setBusy(false)
    }
    await router.invalidate()
  }

  return (
    <div className="account-password">
      {open ? (
        <form method="post" autoComplete="off" onSubmit={submit}>
          <fieldset disabled={!hydrated || busy}>
            <legend className="sr-only">Đổi mật khẩu</legend>
            <div className="accounts-form__fields">
              <label>
                Mật khẩu hiện tại
                <input
                  type="password"
                  name="currentPassword"
                  autoComplete="off"
                  data-bwignore="true"
                  required
                />
              </label>
              <label>
                Mật khẩu mới (ít nhất {PASSWORD_MIN_LENGTH} ký tự)
                <input
                  type="password"
                  name="newPassword"
                  autoComplete="new-password"
                  data-bwignore="true"
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                />
              </label>
              <label>
                Nhập lại mật khẩu mới
                <input
                  type="password"
                  name="confirmPassword"
                  autoComplete="new-password"
                  data-bwignore="true"
                  required
                />
              </label>
            </div>
            <div className="account-row__actions">
              <button type="submit" className="dash-btn dash-btn--primary">
                {busy ? 'Đang lưu…' : 'Lưu mật khẩu'}
              </button>
              <button
                type="button"
                className="dash-btn dash-btn--ghost"
                onClick={toggle}
              >
                Hủy
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <div className="account-row__actions">
          <button
            type="button"
            className="dash-btn dash-btn--ghost"
            disabled={!hydrated}
            onClick={toggle}
          >
            Đổi mật khẩu
          </button>
        </div>
      )}
      {feedback && (
        <p
          className={cx(
            'account-row__feedback',
            feedback.error && 'form-alert',
          )}
          role={feedback.error ? 'alert' : 'status'}
        >
          {feedback.text}
        </p>
      )}
    </div>
  )
}

function CreateAdmin({ onCreated }: { onCreated: (issued: Issued) => void }) {
  const hydrated = useHydrated()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const email = String(fields.get('email') ?? '').trim()
    setBusy(true)
    setError('')
    try {
      const result = await post('create-admin', {
        email,
        displayName: String(fields.get('displayName') ?? ''),
      })
      if (result.ok && result.body.password) {
        onCreated({
          email: email.toLowerCase(),
          password: result.body.password,
          reason: 'Tài khoản quản trị mới',
        })
        await router.invalidate()
      } else if (result.status === 409) {
        setError('Email này đã có tài khoản')
      } else if (result.status === 400) {
        setError('Nhập email hợp lệ, ví dụ ten@langnghe.vn')
      } else {
        setError(failure(result.status))
      }
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      className="dash-card accounts-create"
      aria-label="Tạo tài khoản quản trị"
    >
      <form onSubmit={submit} noValidate>
        <fieldset disabled={!hydrated || busy}>
          <legend>Tạo tài khoản quản trị</legend>
          <p>
            Hệ thống tạo mật khẩu tạm và chỉ hiện một lần. Gửi cho người nhận
            qua kênh riêng và đề nghị họ đổi sau khi đăng nhập
          </p>
          <div className="accounts-form__fields">
            <label>
              Email
              <input type="email" name="email" required autoComplete="off" />
            </label>
            <label>
              Tên hiển thị <small>(không bắt buộc)</small>
              <input type="text" name="displayName" maxLength={120} />
            </label>
          </div>
          {error && (
            <p className="form-alert" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="dash-btn dash-btn--primary">
            {busy ? 'Đang tạo…' : 'Tạo tài khoản'}
          </button>
        </fieldset>
      </form>
    </section>
  )
}

function IssuedPassword({
  issued,
  onDone,
}: {
  issued: Issued
  onDone: () => void
}) {
  const [copied, setCopied] = useState(false)
  return (
    <section className="dash-card accounts-issued" role="alert">
      <div>
        <h2>{issued.reason}</h2>
        <p>
          Mật khẩu tạm cho <strong>{issued.email}</strong>. Chỉ hiện một lần,
          hãy sao chép ngay
        </p>
        <code className="accounts-issued__password">{issued.password}</code>
      </div>
      <div className="accounts-issued__actions">
        <button
          type="button"
          className="dash-btn dash-btn--primary"
          onClick={() => {
            void navigator.clipboard
              .writeText(issued.password)
              .then(() => setCopied(true))
          }}
        >
          {copied ? 'Đã sao chép' : 'Sao chép'}
        </button>
        <button
          type="button"
          className="dash-btn dash-btn--ghost"
          onClick={onDone}
        >
          Đã lưu, ẩn đi
        </button>
      </div>
    </section>
  )
}

function AuditLog({ log }: { log: Array<AuditEntry> }) {
  return (
    <section className="dash-card" aria-labelledby="audit-title">
      <header className="dash-card__head">
        <h2 id="audit-title">Nhật ký quản trị</h2>
        <p>40 thao tác gần nhất của Ban quản lý</p>
      </header>
      {log.length ? (
        <ol className="audit-log">
          {log.map((entry) => (
            <li key={entry.id}>
              <time dateTime={entry.createdAt}>
                {formatDateTime(entry.createdAt)}
              </time>
              <p>
                <strong>{AUDIT_ACTIONS[entry.action]}</strong>
                {entry.target && <> · {entry.target}</>}
                {entry.detail && (
                  <span className="audit-log__detail"> · {entry.detail}</span>
                )}
              </p>
              <span className="audit-log__actor">{entry.actor}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="dash-empty">Chưa có thao tác nào được ghi lại</p>
      )}
    </section>
  )
}
