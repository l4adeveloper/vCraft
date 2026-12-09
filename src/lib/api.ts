/**
 * Lớp gọi API JSON dùng chung cho mã phía trình duyệt. Component chỉ gọi các
 * hàm ở đây thay vì tự dựng `fetch`, nên định dạng yêu cầu (JSON, header) và
 * cách đọc phản hồi (kể cả phản hồi rỗng như 204) nằm ở một chỗ.
 *
 * Ô tải ảnh (`ImageUploader`) vẫn dùng XMLHttpRequest vì cần theo dõi tiến độ
 * tải lên, điều `fetch` chưa hỗ trợ.
 */

/** Các API của ứng dụng; thêm đường dẫn mới vào đây để TypeScript kiểm tra. */
export type ApiPath =
  | '/api/admin'
  | '/api/artisan'
  | '/api/auth'
  | '/api/checkout'
  | '/api/notifications'
  | '/api/orders'
  | '/api/quotation'
  | '/api/quotes'
  | '/api/signup'
  | '/api/views'

export interface ApiResult<T> {
  ok: boolean
  status: number
  /** Nội dung JSON của phản hồi; `{}` khi máy chủ không trả nội dung. */
  data: T
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  /** Gửi dạng JSON; có body mà không ghi method thì mặc định là POST. */
  body?: unknown
  signal?: AbortSignal
  /** Giữ yêu cầu khi trang đóng (ghi lượt xem). */
  keepalive?: boolean
}

export async function callApi<T = Record<string, unknown>>(
  path: ApiPath,
  { method, body, signal, keepalive }: ApiOptions = {},
): Promise<ApiResult<T>> {
  const response = await fetch(path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers:
      body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    keepalive,
  })
  const text = await response.text()
  let data: unknown = {}
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      // Phản hồi không phải JSON (ví dụ trang lỗi của proxy): coi như rỗng.
    }
  }
  return { ok: response.ok, status: response.status, data: data as T }
}

/** Thao tác trong khu quản trị: `POST /api/admin { action, data }`. */
export function adminAction<T = Record<string, unknown>>(
  action: string,
  data: unknown,
) {
  return callApi<T>('/api/admin', { body: { action, data } })
}

/** Chuyển về trang đăng nhập khi phiên đã hết (401). Trả về `true` nếu đã chuyển. */
export function redirectIfSignedOut(result: { status: number }) {
  if (result.status !== 401) return false
  window.location.replace('/login')
  return true
}
