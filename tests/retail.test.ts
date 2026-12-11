import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MAX_RETAIL_QUANTITY, retailLimit } from '#/lib/retail'

describe('retailLimit (số lượng tối đa một đơn lẻ)', () => {
  it('không cho đặt khi hết hàng', () => {
    assert.equal(
      retailLimit({ stockStatus: 'out-of-stock', stockQuantity: 10 }),
      0,
    )
  })
  it('không vượt quá số hàng sẵn có khi xưởng khai số lượng', () => {
    assert.equal(retailLimit({ stockStatus: 'in-stock', stockQuantity: 7 }), 7)
    assert.equal(retailLimit({ stockStatus: 'in-stock', stockQuantity: 0 }), 0)
  })
  it('chặn ở mức tối đa của đơn lẻ', () => {
    assert.equal(
      retailLimit({ stockStatus: 'in-stock', stockQuantity: 500 }),
      MAX_RETAIL_QUANTITY,
    )
    assert.equal(
      retailLimit({ stockStatus: 'made-to-order', stockQuantity: null }),
      MAX_RETAIL_QUANTITY,
    )
  })
})
