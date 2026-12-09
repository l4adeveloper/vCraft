import { PASSWORD_MIN_LENGTH } from '#/lib/account'
import { WorkspaceField, WorkspaceForm } from './workspace-form'

function accountError(status: number) {
  switch (status) {
    case 409:
      return 'Email này đã được dùng cho tài khoản khác'
    case 412:
      return 'Tài khoản vừa thay đổi. Hãy tải lại trang rồi thử lại'
    case 422:
      return 'Mật khẩu hiện tại không đúng'
    case 428:
      return 'Nhập mật khẩu hiện tại để thay đổi email'
    case 429:
      return 'Có quá nhiều lần thử. Vui lòng đợi rồi thử lại'
    case 400:
      return 'Kiểm tra thông tin đã nhập và thử lại'
    default:
      return 'Chưa lưu được thay đổi. Vui lòng thử lại'
  }
}

export function AccountSettings({
  displayName,
  email,
}: {
  displayName: string | null
  email: string
}) {
  return (
    <>
      <section className="dash-card" aria-labelledby="account-info-title">
        <header className="dash-card__head">
          <h2 id="account-info-title">Thông tin tài khoản</h2>
        </header>
        <WorkspaceForm
          action="account"
          label="Lưu thông tin"
          describeError={accountError}
          read={(fields) => ({
            displayName: fields.get('displayName'),
            email: fields.get('email'),
            currentPassword: fields.get('currentPassword'),
          })}
          onSaved={(form) => {
            const password = form.elements.namedItem('currentPassword')
            if (password instanceof HTMLInputElement) password.value = ''
          }}
        >
          <div className="artisan-form__pair">
            <WorkspaceField
              name="displayName"
              label="Họ và tên"
              defaultValue={displayName ?? ''}
              minLength={2}
              maxLength={100}
              autoComplete="name"
              required
            />
            <WorkspaceField
              key={email}
              name="email"
              label="Email đăng nhập"
              type="email"
              defaultValue={email}
              maxLength={254}
              autoComplete="off"
              required
            />
          </div>
          <WorkspaceField
            name="currentPassword"
            label="Mật khẩu hiện tại"
            type="password"
            autoComplete="off"
            data-bwignore="true"
            hint="Chỉ cần nhập khi đổi email đăng nhập"
          />
        </WorkspaceForm>
      </section>

      <section className="dash-card" aria-labelledby="account-password-title">
        <header className="dash-card__head">
          <h2 id="account-password-title">Đổi mật khẩu</h2>
        </header>
        <WorkspaceForm
          action="account-password"
          label="Lưu mật khẩu"
          describeError={accountError}
          read={(fields) => ({
            currentPassword: fields.get('currentPassword'),
            newPassword: fields.get('newPassword'),
          })}
          onSaved={(form) => form.reset()}
        >
          <WorkspaceField
            name="currentPassword"
            label="Mật khẩu hiện tại"
            type="password"
            autoComplete="off"
            data-bwignore="true"
            required
          />
          <div className="artisan-form__pair artisan-form__pair--password">
            <WorkspaceField
              name="newPassword"
              label="Mật khẩu mới"
              type="password"
              autoComplete="new-password"
              data-bwignore="true"
              minLength={PASSWORD_MIN_LENGTH}
              hint={`Ít nhất ${PASSWORD_MIN_LENGTH} ký tự`}
              required
            />
            <WorkspaceField
              name="confirmPassword"
              label="Nhập lại mật khẩu mới"
              type="password"
              autoComplete="new-password"
              data-bwignore="true"
              required
            />
          </div>
        </WorkspaceForm>
      </section>
    </>
  )
}
