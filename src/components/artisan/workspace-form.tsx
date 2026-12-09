import { callApi, redirectIfSignedOut } from '#/lib/api'
import { useContext, useEffect, useId, useRef, useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { FieldErrors, UPLOADER_CHANGE } from './field-errors'
import {
  passwordConfirmationError,
  validateWorkspaceForm,
} from './workspace-validation'
import type { WorkspaceErrors } from './workspace-validation'
import type { FormEvent, InputHTMLAttributes, ReactNode } from 'react'

/** Khung form chung của khu làm việc nghệ nhân: kiểm tra, gửi, báo kết quả. */
type Action =
  'account' | 'account-password' | 'profile' | 'batch' | 'product' | 'quote'
type FormProps = {
  action: Action
  label: string
  read: (fields: FormData) => Record<string, unknown>
  onSaved?: (form: HTMLFormElement) => void
  describeError?: (status: number) => string
  children: ReactNode
}

type FieldProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  | 'defaultValue'
  | 'disabled'
  | 'autoComplete'
  | 'required'
  | 'type'
  | 'min'
  | 'max'
  | 'step'
  | 'minLength'
  | 'maxLength'
  | 'list'
> & {
  name: string
  label: ReactNode
  hint?: ReactNode
  rows?: number
  'data-bwignore'?: 'true'
}

export function WorkspaceField({
  name,
  label,
  hint,
  rows,
  type,
  min,
  max,
  step,
  ...input
}: FieldProps) {
  const id = useId()
  const errors = useContext(FieldErrors)
  const error = input.disabled ? undefined : errors[name]
  const announceError = name === 'confirmPassword'
  const description = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(' ')
  const control = {
    ...input,
    id,
    name,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': description || undefined,
  }

  return (
    <div className={error ? 'field is-invalid' : 'field'}>
      <label htmlFor={id}>
        {label}
        {input.required && (
          <span className="field__mark" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {rows === undefined ? (
        <input {...control} type={type} min={min} max={max} step={step} />
      ) : (
        <textarea {...control} rows={rows} />
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      {(error || announceError) && (
        <small
          id={`${id}-error`}
          className={error ? 'field__error' : 'sr-only'}
          aria-live={announceError ? 'polite' : undefined}
        >
          {error}
        </small>
      )}
    </div>
  )
}

export function WorkspaceForm({
  action,
  label,
  read,
  onSaved,
  describeError,
  children,
}: FormProps) {
  const hydrated = useHydrated()
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [errors, setErrors] = useState<WorkspaceErrors>({})
  const [confirmationError, setConfirmationError] = useState<string>()
  const formRef = useRef<HTMLFormElement>(null)
  const accountForm = action === 'account' || action === 'account-password'
  const fieldErrors = confirmationError
    ? { ...errors, confirmPassword: confirmationError }
    : errors

  // Ô tải ảnh báo thay đổi qua sự kiện riêng; chỉ kiểm tra lại khi đang có lỗi hiện.
  useEffect(() => {
    const form = formRef.current
    if (!form) return
    const recheck = () =>
      setErrors((current) =>
        Object.keys(current).length
          ? validateWorkspaceForm(form).errors
          : current,
      )
    form.addEventListener(UPLOADER_CHANGE, recheck)
    return () => form.removeEventListener(UPLOADER_CHANGE, recheck)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    setMessage('')
    setFailed(false)
    const validation = validateWorkspaceForm(form)
    setErrors(validation.errors)
    if (validation.firstInvalid) {
      const field = validation.firstInvalid
      requestAnimationFrame(() => field.focus())
      return
    }
    const data = read(new FormData(form))
    setSaving(true)
    try {
      const response = await callApi(
        accountForm ? '/api/auth' : '/api/artisan',
        {
          method: accountForm ? 'PATCH' : 'POST',
          body: { action, data },
        },
      )
      if (redirectIfSignedOut(response)) return
      if (response.ok) {
        onSaved?.(form)
        setConfirmationError(undefined)
        setMessage('Đã lưu')
        await router.invalidate()
      } else {
        setFailed(true)
        if (describeError) {
          setMessage(describeError(response.status))
        } else if (response.status === 409 || response.status === 404) {
          setMessage(
            'Yêu cầu đã hoàn tất hoặc không còn được phân bổ cho xưởng. Hãy tải lại trang',
          )
        } else if (response.status === 400) {
          setMessage('Kiểm tra thông tin đã nhập và thử lại')
        } else {
          setMessage('Chưa lưu được thay đổi. Vui lòng thử lại')
        }
      }
    } catch {
      setFailed(true)
      setMessage('Không thể kết nối. Vui lòng thử lại')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      ref={formRef}
      className="artisan-form"
      method="post"
      autoComplete={accountForm ? 'off' : undefined}
      noValidate
      onSubmit={submit}
      onChange={(event) => {
        if (action === 'account-password') {
          setConfirmationError(passwordConfirmationError(event.currentTarget))
        }
        if (Object.keys(errors).length) {
          setErrors(validateWorkspaceForm(event.currentTarget).errors)
        }
      }}
    >
      <fieldset disabled={!hydrated || saving}>
        <FieldErrors.Provider value={fieldErrors}>
          {children}
        </FieldErrors.Provider>
        <div className="artisan-form__actions">
          <button className="btn btn--primary btn--small" type="submit">
            {saving ? 'Đang lưu…' : label}
          </button>
          {message && (
            <p
              className={failed ? 'form-alert' : 'artisan-saved'}
              role={failed ? 'alert' : 'status'}
            >
              {message}
            </p>
          )}
        </div>
      </fieldset>
    </form>
  )
}
