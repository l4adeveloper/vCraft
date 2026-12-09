/**
 * Quy tắc kiểm tra dữ liệu nhập dùng chung cho form phía trình duyệt và cho
 * máy chủ, để hai bên luôn chấp nhận và từ chối giống nhau.
 */

export const PHONE_HINT = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0 hoặc +84'
export const EMAIL_HINT = 'Email chưa đúng định dạng, ví dụ ten@congty.vn'

/** Số điện thoại Việt Nam: 0 hoặc +84 và 9 chữ số; cho phép dấu cách, chấm, gạch. */
export function isVietnamesePhone(value: string) {
  return /^(?:\+84|0)\d{9}$/.test(value.replace(/[\s.-]/g, ''))
}

/** Email dạng ten@ten-mien.xx, tối đa 254 ký tự. */
export function isEmail(value: string) {
  const email = value.trim()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
}
