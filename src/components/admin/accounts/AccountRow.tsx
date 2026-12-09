import { useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { ARTISAN_STATUSES } from '#/lib/account'
import { ACCOUNT_ROLES } from '#/lib/account-admin'
import { cx, formatDateTime, formatNumber } from '#/lib/format'
import type { AccountOperation, ManagedAccount } from '#/lib/account-admin'
import { ChangeOwnPassword } from './AccountForms'
import { OPERATION_CONFIRM, failure, post } from './shared'
import type { Feedback, Issued } from './shared'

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

export function AccountRow({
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
