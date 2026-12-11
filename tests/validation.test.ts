import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isEmail, isVietnamesePhone } from '#/lib/validation'

describe('isVietnamesePhone', () => {
  it('nhận số bắt đầu bằng 0 hoặc +84, cho phép dấu cách, chấm, gạch', () => {
    for (const phone of [
      '0912345678',
      '+84912345678',
      '091 234 5678',
      '091.234-5678',
    ])
      assert.equal(isVietnamesePhone(phone), true, phone)
  })
  it('từ chối số thiếu, thừa chữ số hoặc sai đầu số', () => {
    for (const phone of ['091234567', '09123456789', '1912345678', '', 'abc'])
      assert.equal(isVietnamesePhone(phone), false, phone)
  })
})

describe('isEmail', () => {
  it('nhận email thông thường, bỏ khoảng trắng hai đầu', () => {
    assert.equal(isEmail('ten@congty.vn'), true)
    assert.equal(isEmail('  mai@demo.vcraft.test '), true)
  })
  it('từ chối email sai dạng hoặc quá dài', () => {
    for (const email of [
      'ten@congty',
      'ten congty@vn.vn',
      '@congty.vn',
      'a@b.c',
    ])
      assert.equal(isEmail(email), false, email)
    assert.equal(isEmail(`${'a'.repeat(250)}@x.vn`), false)
  })
})
