import { useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_BYTES } from '#/lib/account'
import { cx } from '#/lib/format'
import type { FormEvent } from 'react'
import { failure, post } from './shared'
import type { Feedback, Issued } from './shared'

/** Form đổi mật khẩu của chính mình, tạo quản trị viên và khung hiện mật khẩu tạm. */
export function ChangeOwnPassword() {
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

export function CreateAdmin({
  onCreated,
}: {
  onCreated: (issued: Issued) => void
}) {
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

export function IssuedPassword({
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
