import { useEffect } from 'react'

/**
 * Ghi một lượt xem trang sản phẩm hoặc trang lô, mỗi trình duyệt một lần mỗi
 * ngày cho mỗi trang. Trình thu thập không chạy JavaScript không được tính.
 */
export function usePageView(kind: 'product' | 'batch', id: string, qr = false) {
  useEffect(() => {
    const key = `vcraft:view:${kind}:${id}:${new Date().toDateString()}`
    try {
      if (window.localStorage.getItem(key)) return
      window.localStorage.setItem(key, '1')
    } catch {
      // Không ghi được bộ nhớ trình duyệt thì vẫn tính lượt xem.
    }
    void fetch('/api/views', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id, qr }),
      keepalive: true,
    }).catch(() => {})
  }, [kind, id, qr])
}
