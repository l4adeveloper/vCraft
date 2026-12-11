/**
 * Header bảo mật gửi kèm mọi phản hồi (trang, API, ảnh).
 *
 * CSP giới hạn nguồn tài nguyên về chính site; ảnh được phép từ HTTPS vì xưởng
 * có thể dùng ảnh ngoài và bản đồ tải ô nền từ OpenStreetMap. Script và style
 * nội tuyến vẫn cần cho dữ liệu hydrate của TanStack Start, script chọn chế độ
 * chuyển động và style do thư viện bản đồ gắn vào.
 */
const isProduction = process.env.NODE_ENV === 'production'

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline'",
  // Khi phát triển, Vite dùng WebSocket để nạp lại trang.
  isProduction ? "connect-src 'self'" : "connect-src 'self' ws: wss:",
].join('; ')

const HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
}

/**
 * Gắn header bảo mật. Khi trang chạy qua HTTPS thì thêm HSTS và yêu cầu trình
 * duyệt nâng mọi tài nguyên lên HTTPS; chạy bản build qua HTTP (ví dụ trình diễn
 * trong mạng nội bộ) thì không, để trang không bị vỡ.
 */
export function withSecurityHeaders(response: Response, request: Request) {
  let target = response
  try {
    target.headers.set('X-Content-Type-Options', 'nosniff')
  } catch {
    // Một số phản hồi (chuyển hướng, phản hồi tải từ nơi khác) có header chỉ đọc.
    target = new Response(response.body, response)
  }
  const https =
    new URL(request.url).protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https'
  const headers: Record<string, string> = {
    ...HEADERS,
    'Content-Security-Policy': https
      ? `${CONTENT_SECURITY_POLICY}; upgrade-insecure-requests`
      : CONTENT_SECURITY_POLICY,
  }
  for (const [name, value] of Object.entries(headers)) {
    if (!target.headers.has(name)) target.headers.set(name, value)
  }
  if (https)
    target.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    )
  return target
}
