import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { imageSrcSet, parseImageUrl, thumbUrl } from '#/lib/images'

const id = '0f8fad5b-d9cb-469f-a165-70867728950e'
const uploaded = `/images/${id}/large.webp`

describe('ảnh', () => {
  it('nhận ảnh đã tải lên và đường dẫn HTTPS, từ chối giao thức khác', () => {
    assert.equal(parseImageUrl(uploaded), uploaded)
    assert.equal(
      parseImageUrl('https://example.com/a.jpg'),
      'https://example.com/a.jpg',
    )
    assert.equal(parseImageUrl('http://example.com/a.jpg'), null)
    assert.equal(parseImageUrl('javascript:alert(1)'), null)
  })
  it('dùng bản thu nhỏ và srcset cho ảnh đã tải lên', () => {
    assert.equal(thumbUrl(uploaded), `/images/${id}/thumb.webp`)
    assert.match(
      imageSrcSet(uploaded) ?? '',
      /thumb\.webp 480w, .*large\.webp 1600w/,
    )
  })
  it('giữ nguyên ảnh ngoài', () => {
    assert.equal(
      thumbUrl('https://example.com/a.jpg'),
      'https://example.com/a.jpg',
    )
    assert.equal(imageSrcSet('https://example.com/a.jpg'), undefined)
  })
})
