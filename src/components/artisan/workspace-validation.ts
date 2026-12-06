import {
  MAX_IMAGE_URL_LENGTH,
  MAX_MILESTONE_PHOTOS,
  MAX_STOCK_QUANTITY,
  MAX_UNIT_PRICE,
  MAX_WORKSHOP_PHOTOS,
  parseHttpsImageUrl,
} from '#/lib/artisan'
import { formatNumber } from '#/lib/format'
import { PASSWORD_MAX_BYTES } from '#/lib/account'
import { isValidDate } from '#/lib/quote'
import { isVisitTime, parseWorkshopOpeningHours } from '#/lib/workshop-hours'
import type { WorkshopOpeningHours } from '#/lib/workshop-hours'

export type WorkspaceErrors = Partial<Record<string, string>>

const imageUrlHelp = `Nhập đường dẫn ảnh hợp lệ bắt đầu bằng https://, tối đa ${formatNumber(MAX_IMAGE_URL_LENGTH)} ký tự`

export function workshopPhotoUrls(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function readWorkshopOpeningHours(
  fields: FormData,
): WorkshopOpeningHours {
  return {
    days: fields.getAll('visitDays').map(Number),
    opensAt: String(fields.get('opensAt') ?? '') || null,
    closesAt: String(fields.get('closesAt') ?? '') || null,
    appointmentOnly: fields.has('appointmentOnly'),
  }
}

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

export function passwordConfirmationError(form: HTMLFormElement) {
  const password = form.elements.namedItem('newPassword')
  const confirmation = form.elements.namedItem('confirmPassword')
  if (
    password instanceof HTMLInputElement &&
    confirmation instanceof HTMLInputElement &&
    password.value !== confirmation.value
  )
    return 'Mật khẩu mới chưa khớp'
}

function fieldError(field: Control) {
  const value = field.type === 'password' ? field.value : field.value.trim()
  if (field instanceof HTMLSelectElement) {
    return field.required && !value
      ? (field.dataset.missing ?? 'Chọn lô sản xuất của sản phẩm')
      : undefined
  }
  if (field.type === 'date') {
    if (field.validity.badInput || (value && !isValidDate(value)))
      return 'Chọn ngày hợp lệ trong lịch'
    if (!value) return 'Chọn ngày thực hiện công đoạn'
    if (field.validity.rangeUnderflow) return 'Chọn ngày từ năm 0001 trở đi'
    if (field.validity.rangeOverflow)
      return 'Ngày thực hiện phải là hôm nay hoặc sớm hơn'
    return
  }

  if (field.type === 'number') {
    if (
      field.name === 'stockQuantity' ||
      field.name.startsWith('variant-stock-')
    ) {
      if (!value && !field.validity.badInput)
        return field.required ? 'Nhập số lượng sẵn có để bán' : undefined
      if (!field.validity.valid)
        return `Nhập số nguyên từ 0 đến ${formatNumber(MAX_STOCK_QUANTITY)} sản phẩm`
      return
    }
    if (!value && !field.validity.badInput) {
      return field.required ? 'Nhập giá bán mỗi sản phẩm' : undefined
    }
    if (!field.validity.valid) {
      return `Nhập số nguyên từ 1 đến ${formatNumber(MAX_UNIT_PRICE)} đồng`
    }
    return
  }

  // "photos" là ảnh xưởng; "photos-…" là ảnh minh chứng của một mốc trong lô.
  if (field.name === 'photos' || field.name.startsWith('photos-')) {
    const limit =
      field.name === 'photos' ? MAX_WORKSHOP_PHOTOS : MAX_MILESTONE_PHOTOS
    const urls = workshopPhotoUrls(value)
    if (urls.length > limit)
      return `Chỉ nhập tối đa ${limit} đường dẫn ảnh, mỗi đường dẫn một dòng`
    if (urls.some((url) => !parseHttpsImageUrl(url)))
      return `${imageUrlHelp}. Mỗi đường dẫn một dòng`
    return
  }

  if (field.type === 'url') {
    if (!parseHttpsImageUrl(value)) return imageUrlHelp
    return
  }

  if (field.required && !value) return 'Vui lòng điền trường bắt buộc này'
  if (field.type === 'email' && field.validity.typeMismatch)
    return 'Nhập địa chỉ email hợp lệ'
  if (/\0|\p{Surrogate}/u.test(field.value))
    return 'Xóa ký tự không hợp lệ hoặc nhập lại nội dung'
  const length = field.type === 'password' ? [...value].length : value.length
  if (length < field.minLength)
    return `Nhập ít nhất ${formatNumber(field.minLength)} ký tự`
  if (field.maxLength >= 0 && value.length > field.maxLength)
    return `Nhập tối đa ${formatNumber(field.maxLength)} ký tự`
  if (
    field.type === 'password' &&
    new TextEncoder().encode(value).length > PASSWORD_MAX_BYTES
  )
    return `Mật khẩu dài tối đa ${PASSWORD_MAX_BYTES} byte`
  if (field.name === 'confirmPassword' && field.form)
    return passwordConfirmationError(field.form)
}

export function validateWorkspaceForm(form: HTMLFormElement) {
  const errors: WorkspaceErrors = {}
  let firstInvalid: HTMLElement | undefined
  let previousDate = ''

  for (const field of form.elements) {
    if (!(
      field instanceof HTMLInputElement ||
      field instanceof HTMLTextAreaElement ||
      field instanceof HTMLSelectElement
    ))
      continue
    // Ô tải ảnh: giá trị nằm trong trường ẩn, kiểm tra riêng theo các thuộc tính data-.
    if (
      field instanceof HTMLInputElement &&
      field.dataset.uploader !== undefined
    ) {
      const error =
        field.dataset.busy !== undefined
          ? 'Đợi ảnh tải lên xong rồi lưu'
          : field.dataset.required !== undefined && !field.value.trim()
            ? 'Tải lên ảnh sản phẩm'
            : undefined
      if (error) {
        errors[field.name] = error
        firstInvalid ??=
          (field.dataset.focus &&
            form.ownerDocument.getElementById(field.dataset.focus)) ||
          undefined
      }
      continue
    }
    if (!field.name || !field.willValidate) continue

    let error = fieldError(field)
    if (!error && field.type === 'date') {
      if (field.value < previousDate)
        error = 'Chọn ngày bằng hoặc sau ngày của công đoạn trước'
      previousDate = field.value
    }
    if (error) {
      errors[field.name] = error
      firstInvalid ??= field
    }
  }

  const opensAt = form.elements.namedItem('opensAt')
  const closesAt = form.elements.namedItem('closesAt')
  if (
    opensAt instanceof HTMLInputElement &&
    closesAt instanceof HTMLInputElement
  ) {
    const hours = readWorkshopOpeningHours(new FormData(form))
    if (
      opensAt.validity.badInput ||
      closesAt.validity.badInput ||
      parseWorkshopOpeningHours(hours) === undefined
    ) {
      if (!hours.days.length) {
        errors.visitDays = 'Chọn ít nhất một ngày đón khách'
        firstInvalid ??=
          form.querySelector<HTMLInputElement>('[name="visitDays"]') ??
          undefined
      }
      if (!isVisitTime(hours.opensAt)) {
        errors.opensAt = 'Nhập giờ mở cửa'
        firstInvalid ??= opensAt
      }
      if (!isVisitTime(hours.closesAt) || hours.opensAt === hours.closesAt) {
        errors.closesAt = !isVisitTime(hours.closesAt)
          ? 'Nhập giờ đóng cửa'
          : 'Giờ đóng cửa phải khác giờ mở cửa'
        firstInvalid ??= closesAt
      }
    }
  }

  return { errors, firstInvalid }
}
