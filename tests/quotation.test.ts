import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { canBid, isQuoteDeclined, validUnitPrice } from '#/lib/quotation'
import type { DirectQuote, QuotationState } from '#/lib/quotation'

describe('máy trạng thái báo giá', () => {
  it('chỉ nhận chào giá khi yêu cầu đã gửi hoặc đang chào giá', () => {
    const open: Array<QuotationState> = ['sent', 'bidding']
    const closed: Array<QuotationState> = [
      'accepted',
      'in-production',
      'delivered',
    ]
    for (const state of open) assert.equal(canBid(state), true, state)
    for (const state of closed) assert.equal(canBid(state), false, state)
  })
  it('coi yêu cầu bị từ chối khi mọi xưởng nhận đều từ chối lúc còn mở', () => {
    const quote = {
      state: 'bidding',
      sentCount: 3,
      declinedCount: 3,
    } as DirectQuote
    assert.equal(isQuoteDeclined(quote), true)
    assert.equal(isQuoteDeclined({ ...quote, declinedCount: 2 }), false)
    assert.equal(isQuoteDeclined({ ...quote, state: 'accepted' }), false)
  })
})

describe('validUnitPrice', () => {
  it('nhận số nguyên dương đến 1 tỉ đồng', () => {
    assert.equal(validUnitPrice(1), true)
    assert.equal(validUnitPrice(1_000_000_000), true)
  })
  it('từ chối số 0, số âm, số lẻ, quá lớn hoặc không phải số', () => {
    for (const value of [0, -5, 1.5, 1_000_000_001, '100', null])
      assert.equal(validUnitPrice(value), false, String(value))
  })
})
