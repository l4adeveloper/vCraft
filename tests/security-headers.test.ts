import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withSecurityHeaders } from '#/server/security-headers'

test('mọi phản hồi có header bảo mật cơ bản', () => {
  const response = withSecurityHeaders(
    new Response('ok'),
    new Request('http://localhost:3000/home'),
  )
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY')
  assert.match(
    response.headers.get('Content-Security-Policy') ?? '',
    /frame-ancestors 'none'/,
  )
  assert.equal(response.headers.get('Strict-Transport-Security'), null)
  assert.doesNotMatch(
    response.headers.get('Content-Security-Policy') ?? '',
    /upgrade-insecure-requests/,
    'chạy qua HTTP thì không ép tài nguyên lên HTTPS',
  )
})

test('HSTS và nâng tài nguyên lên HTTPS chỉ khi chạy qua HTTPS', () => {
  const response = withSecurityHeaders(
    new Response('ok'),
    new Request('http://vcraft.vn/home', {
      headers: { 'x-forwarded-proto': 'https' },
    }),
  )
  assert.match(
    response.headers.get('Strict-Transport-Security') ?? '',
    /max-age/,
  )
  assert.match(
    response.headers.get('Content-Security-Policy') ?? '',
    /upgrade-insecure-requests/,
  )
})

test('phản hồi chuyển hướng có header chỉ đọc vẫn được gắn header', () => {
  const response = withSecurityHeaders(
    Response.redirect('http://localhost:3000/products', 308),
    new Request('http://localhost:3000/san-pham'),
  )
  assert.equal(response.status, 308)
  assert.equal(
    response.headers.get('Location'),
    'http://localhost:3000/products',
  )
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY')
})

test('header riêng của route không bị ghi đè', () => {
  const response = withSecurityHeaders(
    new Response('ok', { headers: { 'Referrer-Policy': 'no-referrer' } }),
    new Request('http://localhost:3000/images/a/b.webp'),
  )
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer')
})
