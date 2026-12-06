import { useEffect, useRef, useState } from 'react'
import { Link, useHydrated } from '@tanstack/react-router'
import {
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  accountPage,
} from '#/lib/account'
import type { AccountRole, SignupRole } from '#/lib/account'
import type { FormEvent } from 'react'

const SIGNUP_ROLES = [
  { value: 'customer', label: 'Khách hàng' },
  { value: 'artisan', label: 'Nghệ nhân' },
] as const

export function AuthForm({
  mode,
  redirectTo,
}: {
  mode: 'login' | 'signup'
  redirectTo?: '/cart'
}) {
  const hydrated = useHydrated()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [signupRole, setSignupRole] = useState<SignupRole | null>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const signingUp = mode === 'signup'
  const pickingRole = signingUp && signupRole === null
  const title = signingUp ? 'Đăng ký tài khoản' : 'Đăng nhập'

  useEffect(() => {
    if (signupRole) nameInput.current?.focus()
  }, [signupRole])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || pickingRole) return
    const form = new FormData(event.currentTarget)
    const password = form.get('password')
    if (signingUp && password !== form.get('confirmPassword')) {
      setError('Mật khẩu nhập lại chưa khớp')
      document.getElementById('auth-confirm-password')?.focus()
      return
    }

    setBusy(true)
    setError('')
    try {
      const response = await fetch(signingUp ? '/api/signup' : '/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.get('email'),
          password,
          name: form.get('name'),
          role: signupRole ?? undefined,
        }),
      })
      if (response.ok) {
        if (signingUp) {
          const { role } = (await response.json()) as { role?: AccountRole }
          window.location.assign(accountPage(role ?? signupRole ?? 'customer'))
        } else {
          window.location.assign(redirectTo ?? '/home')
        }
        return
      }

      if (response.status === 429) {
        setError('Bạn đã thử quá nhiều lần. Vui lòng thử lại sau')
      } else if (signingUp && response.status === 400) {
        setError(
          `Kiểm tra thông tin và dùng mật khẩu từ ${PASSWORD_MIN_LENGTH} ký tự, tối đa ${PASSWORD_MAX_BYTES} byte`,
        )
      } else if (signingUp && response.status === 409) {
        setError(
          'Không thể đăng ký với email này. Nếu đã có tài khoản, hãy đăng nhập',
        )
      } else if (
        !signingUp &&
        (response.status === 401 || response.status === 400)
      ) {
        setError('Email hoặc mật khẩu chưa đúng')
      } else if (
        !signingUp &&
        response.status === 403 &&
        ((await response.json().catch(() => null)) as { error?: string } | null)
          ?.error === 'disabled'
      ) {
        setError('Tài khoản đã bị khóa. Vui lòng liên hệ Ban quản lý làng nghề')
      } else {
        setError('Không thể tiếp tục lúc này. Vui lòng thử lại')
      }
    } catch {
      setError('Không thể kết nối. Vui lòng thử lại')
    }
    setBusy(false)
  }

  return (
    <div className="account-panel">
      <Link to="/home" className="wordmark">
        vCraft
      </Link>
      <h1>{title}</h1>
      {pickingRole && (
        <fieldset className="account-panel__role-picker" disabled={!hydrated}>
          <legend>Bạn muốn đăng ký với vai trò nào?</legend>
          {SIGNUP_ROLES.map(({ value, label }) => (
            <button
              key={value}
              className="btn btn--ghost"
              type="button"
              onClick={() => setSignupRole(value)}
            >
              {label}
            </button>
          ))}
        </fieldset>
      )}
      <form
        hidden={pickingRole}
        onSubmit={submit}
        method="post"
        action={signingUp ? '/api/signup' : '/api/auth'}
      >
        <fieldset disabled={!hydrated || busy || pickingRole}>
          {signingUp && signupRole && (
            <div className="account-panel__role-summary">
              <span>
                {SIGNUP_ROLES.find(({ value }) => value === signupRole)?.label}
              </span>
              <button
                className="btn btn--ghost btn--small"
                type="button"
                onClick={() => {
                  setSignupRole(null)
                  setError('')
                }}
              >
                Đổi loại tài khoản
              </button>
            </div>
          )}
          {signingUp && (
            <div className="field">
              <label htmlFor="auth-name">Họ và tên</label>
              <input
                id="auth-name"
                ref={nameInput}
                name="name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
              />
            </div>
          )}
          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
            />
          </div>
          <div className="field">
            <label htmlFor="auth-password">Mật khẩu</label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              required
              minLength={signingUp ? PASSWORD_MIN_LENGTH : undefined}
              maxLength={PASSWORD_MAX_BYTES}
              aria-describedby={signingUp ? 'auth-password-hint' : undefined}
            />
            {signingUp && (
              <p className="field__hint" id="auth-password-hint">
                Ít nhất {PASSWORD_MIN_LENGTH} ký tự
              </p>
            )}
          </div>
          {signingUp && (
            <div className="field">
              <label htmlFor="auth-confirm-password">Nhập lại mật khẩu</label>
              <input
                id="auth-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
              />
            </div>
          )}
          {error && (
            <p role="alert" className="form-alert">
              {error}
            </p>
          )}
          <button className="btn btn--primary" type="submit">
            {busy ? (signingUp ? 'Đang đăng ký…' : 'Đang đăng nhập…') : title}
          </button>
        </fieldset>
      </form>
      <p>
        {signingUp ? (
          <>
            Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
          </>
        ) : (
          <>
            Chưa có tài khoản? <Link to="/signup">Đăng ký</Link>
          </>
        )}
      </p>
    </div>
  )
}
