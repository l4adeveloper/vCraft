import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { callApi } from '#/lib/api'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

function mockFetch(status: number, text: string) {
  const calls: Array<{ url: string; init: RequestInit }> = []
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(text || null, { status })
  }) as typeof fetch
  return calls
}

describe('callApi', () => {
  it('gửi JSON bằng POST khi có body và đọc phản hồi JSON', async () => {
    const calls = mockFetch(201, '{"code":"DH-1"}')
    const result = await callApi<{ code: string }>('/api/orders', {
      body: { a: 1 },
    })
    assert.equal(calls[0].init.method, 'POST')
    assert.equal(calls[0].init.body, '{"a":1}')
    assert.deepEqual(result, { ok: true, status: 201, data: { code: 'DH-1' } })
  })
  it('dùng GET khi không có body và chịu được phản hồi rỗng', async () => {
    const calls = mockFetch(204, '')
    const result = await callApi('/api/views')
    assert.equal(calls[0].init.method, 'GET')
    assert.deepEqual(result, { ok: true, status: 204, data: {} })
  })
  it('không ném lỗi khi phản hồi không phải JSON', async () => {
    mockFetch(502, '<html>Bad gateway</html>')
    const result = await callApi('/api/admin', { body: {} })
    assert.equal(result.ok, false)
    assert.deepEqual(result.data, {})
  })
})
