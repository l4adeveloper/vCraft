import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isoDate, isValidDate, validate } from '#/lib/quote'
import type { Values } from '#/lib/quote'

const valid: Values = {
  productType: 'Cốc, ly',
  quantity: '500',
  deadline: isoDate(30),
  budget: '',
  customization: '',
  name: 'Nguyễn Thị Mai',
  organization: '',
  email: 'mai@sen.vn',
  phone: '0912345678',
}

describe('validate (form yêu cầu báo giá)', () => {
  it('không báo lỗi với yêu cầu hợp lệ', () => {
    assert.deepEqual(validate(valid), {})
  })
  it('bắt buộc loại sản phẩm, số lượng nguyên dương và hạn giao sau hôm nay', () => {
    const errors = validate({
      ...valid,
      productType: '',
      quantity: '1.5',
      deadline: isoDate(0),
    })
    assert.ok(errors.productType)
    assert.ok(errors.quantity)
    assert.ok(errors.deadline)
  })
  it('giới hạn số lượng tối đa 1.000.000', () => {
    assert.ok(validate({ ...valid, quantity: '1000001' }).quantity)
    assert.equal(
      validate({ ...valid, quantity: '1000000' }).quantity,
      undefined,
    )
  })
  it('kiểm tra email và số điện thoại bằng quy tắc dùng chung', () => {
    const errors = validate({ ...valid, email: 'sai', phone: '123' })
    assert.ok(errors.email)
    assert.ok(errors.phone)
  })
})

describe('isValidDate', () => {
  it('chỉ nhận ngày có thật theo dạng YYYY-MM-DD', () => {
    assert.equal(isValidDate('2026-02-28'), true)
    assert.equal(isValidDate('2026-02-30'), false)
    assert.equal(isValidDate('28/02/2026'), false)
  })
})
