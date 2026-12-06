import { useContext, useEffect, useId, useRef, useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { PASSWORD_MIN_LENGTH } from '#/lib/account'
import {
  MAX_BATCH_MILESTONES,
  MAX_EXPERIENCE_LENGTH,
  MAX_MILESTONE_NOTE_LENGTH,
  MAX_MILESTONE_PHOTOS,
  MAX_STAGE_LENGTH,
  MAX_STOCK_QUANTITY,
  MAX_UNIT_PRICE,
  MAX_WORKSHOP_PHOTOS,
  PRODUCTION_STAGES,
  STOCK_STATUSES,
} from '#/lib/artisan'
import { isoDate } from '#/lib/quote'
import { useCatalog } from '#/lib/use-catalog'
import { VISIT_DAYS } from '#/lib/workshop-hours'
import { FieldErrors, UPLOADER_CHANGE } from './field-errors'
import { ImageUploader } from './ImageUploader'
import { ProductVariantEditor } from './ProductVariantEditor'
import { WorkshopLocationField } from './WorkshopLocationField'
import {
  passwordConfirmationError,
  readWorkshopOpeningHours,
  validateWorkspaceForm,
  workshopPhotoUrls,
} from './workspace-validation'
import type { WorkspaceErrors } from './workspace-validation'
import type {
  ArtisanProduct,
  ArtisanQuote,
  BatchMilestone,
  ProductionBatch,
  StockStatus,
  WorkshopProfile,
} from '#/lib/artisan'
import type { WorkshopOpeningHours } from '#/lib/workshop-hours'
import type { FormEvent, InputHTMLAttributes, ReactNode } from 'react'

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

function WorkspaceField({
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

function WorkspaceForm({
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
      const response = await fetch(accountForm ? '/api/auth' : '/api/artisan', {
        method: accountForm ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, data }),
      })
      if (response.status === 401) {
        window.location.replace('/login')
        return
      }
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

function WorkshopHoursFields({
  hours,
}: {
  hours: WorkshopOpeningHours | null
}) {
  const error = useContext(FieldErrors).visitDays
  const errorId = useId()

  return (
    <fieldset className="workshop-hours">
      <legend>Giờ đón khách</legend>
      <small>Để trống ngày và giờ nếu xưởng chưa có lịch cố định</small>
      <fieldset
        className="workshop-hours__days"
        aria-describedby={error ? errorId : undefined}
      >
        <legend>Ngày đón khách</legend>
        {VISIT_DAYS.map(({ day, label }) => (
          <label key={day} className="workshop-hours__choice">
            <input
              type="checkbox"
              name="visitDays"
              value={day}
              defaultChecked={hours?.days.includes(day)}
            />
            {label}
          </label>
        ))}
        {error && (
          <small id={errorId} className="field__error">
            {error}
          </small>
        )}
      </fieldset>
      <div className="artisan-form__pair">
        <WorkspaceField
          name="opensAt"
          type="time"
          label="Mở cửa từ"
          defaultValue={hours?.opensAt ?? ''}
        />
        <WorkspaceField
          name="closesAt"
          type="time"
          label="Đóng cửa lúc"
          defaultValue={hours?.closesAt ?? ''}
        />
      </div>
      <label className="workshop-hours__choice">
        <input
          type="checkbox"
          name="appointmentOnly"
          defaultChecked={hours?.appointmentOnly}
        />
        Chỉ đón khách theo hẹn
      </label>
    </fieldset>
  )
}

/** Loại sản phẩm xưởng nhận làm: dùng để gửi yêu cầu báo giá đến đúng xưởng. */
function ProductTypesField({ selected }: { selected: Array<string> }) {
  const hintId = useId()
  const catalog = useCatalog()
  return (
    <fieldset
      className="workshop-hours product-types"
      aria-describedby={hintId}
    >
      <legend>Loại sản phẩm xưởng nhận làm</legend>
      <small id={hintId}>
        Khách gửi yêu cầu báo giá loại nào, xưởng nhận làm loại đó sẽ nhận được
        yêu cầu. Sản phẩm xưởng đã đăng cũng được tính
      </small>
      <div className="workshop-hours__days">
        {[
          ...catalog.productTypes,
          // Loại đã bỏ khỏi danh mục nhưng xưởng còn chọn: vẫn hiện để bỏ chọn được.
          ...selected.filter((type) => !catalog.productTypes.includes(type)),
        ].map((type) => (
          <label key={type} className="workshop-hours__choice">
            <input
              type="checkbox"
              name="productTypes"
              value={type}
              defaultChecked={selected.includes(type)}
            />
            {type}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function ProfileForm({ profile }: { profile: WorkshopProfile | null }) {
  const [location, setLocation] = useState(profile?.location ?? null)

  return (
    <WorkspaceForm
      action="profile"
      label="Lưu hồ sơ xưởng"
      read={(fields) => ({
        name: fields.get('name'),
        history: fields.get('history'),
        photoUrls: workshopPhotoUrls(String(fields.get('photos') ?? '')),
        certificates: fields.get('certificates'),
        productTypes: fields.getAll('productTypes'),
        experience: fields.get('experience'),
        location,
        openingHours: readWorkshopOpeningHours(fields),
      })}
    >
      {profile?.moderationNote && (
        <p className="form-alert" role="alert">
          {profile.resubmitted
            ? 'Đã gửi bản sửa, đang chờ Ban quản lý xem lại. '
            : 'Ban quản lý đã tạm ẩn xưởng khỏi trang công khai. Sửa hồ sơ theo góp ý rồi lưu để gửi lại. '}
          Lý do: {profile.moderationNote}
        </p>
      )}
      <WorkspaceField
        name="name"
        label="Tên xưởng hoặc hộ gia đình"
        defaultValue={profile?.name}
        required
        minLength={2}
        maxLength={120}
      />
      <WorkspaceField
        name="history"
        label="Lịch sử gia đình và nghề"
        rows={5}
        defaultValue={profile?.history}
        required
        maxLength={2000}
      />
      <ProductTypesField selected={profile?.productTypes ?? []} />
      <WorkshopLocationField location={location} onChange={setLocation} />
      <WorkshopHoursFields hours={profile?.openingHours ?? null} />
      <WorkspaceField
        name="experience"
        label="Trải nghiệm cho khách"
        rows={2}
        defaultValue={profile?.experience}
        maxLength={MAX_EXPERIENCE_LENGTH}
        hint="Không bắt buộc. Ví dụ: tự nặn và vẽ men một chiếc cốc, khoảng 2 giờ. Hiện trên bản đồ làng nghề"
      />
      <ImageUploader
        name="photos"
        label="Hình ảnh xưởng"
        max={MAX_WORKSHOP_PHOTOS}
        defaultUrls={profile?.photoUrls}
        hint="Không bắt buộc"
      />
      <WorkspaceField
        name="certificates"
        label="Chứng nhận chất lượng"
        rows={3}
        defaultValue={profile?.certificates}
        maxLength={1200}
        hint="Ghi tên chứng nhận, đơn vị cấp, số hiệu và ngày cấp nếu có"
      />
    </WorkspaceForm>
  )
}

type MilestoneRow = BatchMilestone & { key: number }

function defaultMilestones(): Array<BatchMilestone> {
  return PRODUCTION_STAGES.map((stage) => ({
    stage,
    date: '',
    note: '',
    photoUrls: [],
  }))
}

/**
 * Lô sản xuất: tên lô và danh sách mốc theo thứ tự thời gian. Mỗi mốc có công
 * đoạn, ngày làm, ghi chú và tối đa 4 ảnh minh chứng.
 */
export function BatchForm({ batch }: { batch?: ProductionBatch }) {
  const pendingId = useRef<string | null>(null)
  const nextKey = useRef(0)
  const stageList = useId()
  const toRows = (milestones: Array<BatchMilestone>) =>
    milestones.map((milestone) => ({ ...milestone, key: nextKey.current++ }))
  const [rows, setRows] = useState<Array<MilestoneRow>>(() =>
    toRows(batch?.journal ?? defaultMilestones()),
  )

  return (
    <WorkspaceForm
      action="batch"
      label={batch ? 'Lưu lô sản xuất' : 'Tạo lô và mã QR'}
      read={(fields) => ({
        id: batch?.id ?? (pendingId.current ??= crypto.randomUUID()),
        name: fields.get('name'),
        journal: rows.map(({ key }) => ({
          stage: fields.get(`stage-${key}`),
          date: fields.get(`date-${key}`),
          note: fields.get(`note-${key}`),
          photoUrls: workshopPhotoUrls(
            String(fields.get(`photos-${key}`) ?? ''),
          ),
        })),
      })}
      onSaved={(form) => {
        if (!batch) {
          pendingId.current = null
          form.reset()
          setRows(toRows(defaultMilestones()))
        }
      }}
    >
      <WorkspaceField
        name="name"
        label="Tên lô"
        defaultValue={batch?.name}
        required
        minLength={2}
        maxLength={120}
        hint="Ví dụ: Lô bình men lam tháng 11. Mọi sản phẩm cùng lô dùng chung nhật ký và mã QR"
      />
      <datalist id={stageList}>
        {PRODUCTION_STAGES.map((stage) => (
          <option key={stage} value={stage} />
        ))}
      </datalist>
      <fieldset className="artisan-journal-fields">
        <legend>Nhật ký sản xuất của lô</legend>
        <p>
          Ghi các mốc theo thứ tự thời gian, kèm ảnh minh chứng nếu có. Các mốc
          có thể diễn ra cùng ngày
        </p>
        <ol className="batch-milestones">
          {rows.map((row, index) => (
            <li className="batch-milestone" key={row.key}>
              <div className="batch-milestone__head">
                <span>Mốc {index + 1}</span>
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      setRows((current) =>
                        current.filter((item) => item.key !== row.key),
                      )
                    }
                  >
                    Xóa mốc {index + 1}
                  </button>
                )}
              </div>
              <div className="artisan-form__pair">
                <WorkspaceField
                  name={`stage-${row.key}`}
                  label="Công đoạn"
                  list={stageList}
                  defaultValue={row.stage}
                  required
                  maxLength={MAX_STAGE_LENGTH}
                />
                <WorkspaceField
                  name={`date-${row.key}`}
                  label="Ngày thực hiện"
                  type="date"
                  required
                  min="0001-01-01"
                  max={isoDate(0)}
                  defaultValue={row.date}
                />
              </div>
              <WorkspaceField
                name={`note-${row.key}`}
                label="Ghi chú"
                maxLength={MAX_MILESTONE_NOTE_LENGTH}
                defaultValue={row.note}
              />
              <ImageUploader
                name={`photos-${row.key}`}
                label={`Ảnh minh chứng mốc ${index + 1}`}
                max={MAX_MILESTONE_PHOTOS}
                defaultUrls={row.photoUrls}
                hint="Không bắt buộc"
              />
            </li>
          ))}
        </ol>
        {rows.length < MAX_BATCH_MILESTONES && (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() =>
              setRows((current) => [
                ...current,
                {
                  stage: '',
                  date: '',
                  note: '',
                  photoUrls: [],
                  key: nextKey.current++,
                },
              ])
            }
          >
            + Thêm mốc
          </button>
        )}
      </fieldset>
    </WorkspaceForm>
  )
}

function BatchSelect({
  batches,
  defaultValue,
}: {
  batches: Array<ProductionBatch>
  defaultValue?: string
}) {
  const id = useId()
  const error = useContext(FieldErrors).batchId
  return (
    <div className={error ? 'field is-invalid' : 'field'}>
      <label htmlFor={id}>
        Lô sản xuất
        <span className="field__mark" aria-hidden="true">
          {' '}
          *
        </span>
      </label>
      <select
        id={id}
        name="batchId"
        required
        defaultValue={defaultValue ?? ''}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
      >
        <option value="">Chọn lô</option>
        {batches.map((batch) => (
          <option key={batch.id} value={batch.id}>
            {batch.name} · {batch.code}
          </option>
        ))}
      </select>
      <small id={`${id}-hint`}>
        Sản phẩm dùng nhật ký và mã QR của lô đã chọn
      </small>
      {error && (
        <small id={`${id}-error`} className="field__error">
          {error}
        </small>
      )}
    </div>
  )
}

function ProductTypeSelect({ defaultValue }: { defaultValue?: string }) {
  const id = useId()
  const catalog = useCatalog()
  const error = useContext(FieldErrors).productType
  return (
    <div className={error ? 'field is-invalid' : 'field'}>
      <label htmlFor={id}>
        Phân loại
        <span className="field__mark" aria-hidden="true">
          {' '}
          *
        </span>
      </label>
      <select
        id={id}
        name="productType"
        required
        data-missing="Chọn phân loại của sản phẩm"
        defaultValue={defaultValue ?? ''}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        <option value="">Chọn phân loại</option>
        {catalog.productTypes.map((type) => (
          <option key={type} value={type}>
            {type}
          </option>
        ))}
      </select>
      {error && (
        <small id={`${id}-error`} className="field__error">
          {error}
        </small>
      )}
    </div>
  )
}

function StockStatusSelect({
  value,
  onChange,
}: {
  value: StockStatus
  onChange: (value: StockStatus) => void
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>Tình trạng hàng</label>
      <select
        id={id}
        name="stockStatus"
        value={value}
        onChange={(event) => onChange(event.target.value as StockStatus)}
      >
        {(Object.keys(STOCK_STATUSES) as Array<StockStatus>).map((status) => (
          <option key={status} value={status}>
            {STOCK_STATUSES[status]}
          </option>
        ))}
      </select>
    </div>
  )
}

export function ProductForm({
  product,
  batches,
}: {
  product?: ArtisanProduct
  batches: Array<ProductionBatch>
}) {
  const pendingId = useRef<string | null>(null)
  const [stockStatus, setStockStatus] = useState<StockStatus>(
    product?.stockStatus ?? 'in-stock',
  )
  const [variants, setVariants] = useState(product?.variants ?? [])

  return (
    <WorkspaceForm
      action="product"
      label={product ? 'Lưu thay đổi' : 'Đăng sản phẩm'}
      describeError={(status) =>
        status === 423
          ? 'Sản phẩm còn đơn cũ đang giữ hàng. Hoàn tất, hủy hoặc từ chối các đơn đó trước khi chuyển sang quản lý kho theo bộ / phiên bản'
          : status === 409
            ? 'Giá hoặc kho vừa thay đổi (có thể có đơn mới). Tải lại trang để xem số lượng mới trước khi lưu'
            : status === 400
              ? 'Kiểm tra các ô bắt buộc và tên từng lựa chọn. Tên bộ / phiên bản không được trùng nhau'
              : 'Chưa lưu được sản phẩm. Kiểm tra quyền của xưởng rồi thử lại'
      }
      read={(fields) => {
        const id = product?.id ?? (pendingId.current ??= crypto.randomUUID())
        return {
          id,
          name: fields.get('name'),
          description: fields.get('description'),
          price: variants[0]?.price ?? Number(fields.get('price')),
          photoUrl: fields.get('photoUrl'),
          batchId: fields.get('batchId'),
          productType: fields.get('productType'),
          minOrder: Number(fields.get('minOrder')),
          leadTimeDays: fields.get('leadTimeDays')
            ? Number(fields.get('leadTimeDays'))
            : null,
          variants,
          stockVersion: product?.stockVersion,
          stockStatus: variants[0]?.stockStatus ?? fields.get('stockStatus'),
          stockQuantity: variants.length
            ? variants[0].stockQuantity
            : stockStatus === 'out-of-stock'
              ? 0
              : fields.get('stockQuantity')
                ? Number(fields.get('stockQuantity'))
                : null,
          hidden: fields.has('hidden'),
        }
      }}
      onSaved={(form) => {
        if (!product) {
          pendingId.current = null
          form.reset()
          setStockStatus('in-stock')
          setVariants([])
        }
      }}
    >
      <div className="artisan-form__pair">
        <WorkspaceField
          name="name"
          label="Tên sản phẩm"
          defaultValue={product?.name}
          required
          minLength={2}
          maxLength={120}
        />
        <WorkspaceField
          name="price"
          label="Giá bán mỗi sản phẩm (₫)"
          type="number"
          defaultValue={product?.price}
          required
          disabled={!!variants.length}
          min={1}
          max={MAX_UNIT_PRICE}
          step={1}
        />
      </div>
      {product?.moderationNote && (
        <p className="form-alert" role="alert">
          {product.resubmitted
            ? 'Đã gửi bản sửa, đang chờ Ban quản lý xem lại. '
            : 'Ban quản lý đã ẩn sản phẩm này. Sửa theo góp ý rồi lưu để gửi lại. '}
          Lý do: {product.moderationNote}
        </p>
      )}
      <ProductTypeSelect defaultValue={product?.productType ?? undefined} />
      <div className="artisan-form__pair">
        <WorkspaceField
          name="minOrder"
          label="Đặt tối thiểu (sản phẩm)"
          type="number"
          defaultValue={product?.minOrder ?? 1}
          required
          min={1}
          max={1_000_000}
          step={1}
        />
        <WorkspaceField
          name="leadTimeDays"
          label="Thời gian làm (ngày)"
          type="number"
          defaultValue={product?.leadTimeDays ?? ''}
          min={1}
          max={365}
          step={1}
        />
      </div>
      <fieldset className="product-base-stock" disabled={!!variants.length}>
        <div className="artisan-form__pair artisan-form__pair--stock">
          <StockStatusSelect value={stockStatus} onChange={setStockStatus} />
          <WorkspaceField
            name="stockQuantity"
            label="Số lượng sẵn có để bán"
            type="number"
            defaultValue={product?.stockQuantity ?? ''}
            required={stockStatus === 'in-stock'}
            disabled={stockStatus !== 'in-stock'}
            min={0}
            max={MAX_STOCK_QUANTITY}
            step={1}
            hint={
              stockStatus === 'in-stock'
                ? 'Số hàng còn có thể bán ngay. Tự trừ khi khách đặt mua, hoàn lại khi đơn bị hủy hoặc từ chối'
                : stockStatus === 'made-to-order'
                  ? 'Sản phẩm được làm sau khi có đơn, không tính vào hàng sẵn có'
                  : 'Sản phẩm đang tạm hết hàng'
            }
          />
        </div>
      </fieldset>
      <ProductVariantEditor variants={variants} onChange={setVariants} />
      <label className="workshop-hours__choice">
        <input type="checkbox" name="hidden" defaultChecked={product?.hidden} />
        Tạm ẩn khỏi cửa hàng (vẫn giữ trong khu làm việc)
      </label>
      <ImageUploader
        name="photoUrl"
        label="Ảnh sản phẩm"
        max={1}
        defaultUrls={product ? [product.photoUrl] : []}
        required
      />
      <WorkspaceField
        name="description"
        label="Mô tả sản phẩm"
        rows={3}
        defaultValue={product?.description}
        required
        maxLength={1200}
      />
      <BatchSelect
        batches={batches}
        defaultValue={
          product?.batchId ?? (batches.length === 1 ? batches[0].id : undefined)
        }
      />
    </WorkspaceForm>
  )
}

export function ReplyForm({ quote }: { quote: ArtisanQuote }) {
  return (
    <WorkspaceForm
      action="quote"
      label={quote.reply ? 'Cập nhật phản hồi' : 'Gửi phản hồi'}
      read={(fields) => ({
        id: quote.id,
        message: fields.get('message'),
        unitPrice: fields.get('price') ? Number(fields.get('price')) : null,
      })}
    >
      <WorkspaceField
        name="message"
        label="Nội dung phản hồi"
        rows={3}
        defaultValue={quote.reply?.message}
        required
        maxLength={1200}
      />
      <WorkspaceField
        name="price"
        label="Đơn giá chào (₫/sản phẩm, không bắt buộc)"
        type="number"
        min={1}
        max={MAX_UNIT_PRICE}
        step={1}
        defaultValue={quote.reply?.unitPrice ?? undefined}
      />
    </WorkspaceForm>
  )
}
