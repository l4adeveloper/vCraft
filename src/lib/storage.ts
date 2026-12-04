import { useSyncExternalStore } from 'react'
import type { QuoteReceipt } from '#/data/types'
import type { QuoteSubmission, SentQuote } from '#/lib/quotation'

type LocalReceipt = QuoteReceipt & { status: 'sent' | 'saved-locally' }

const REQUESTS_KEY = 'vcraft:quote-requests:v1'

const EMPTY: Array<LocalReceipt> = []
let cache: Array<LocalReceipt> | null = null
const listeners = new Set<() => void>()

function readRequests(): Array<LocalReceipt> {
  if (cache) return cache
  try {
    const raw = window.localStorage.getItem(REQUESTS_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    cache = Array.isArray(parsed)
      ? (parsed as Array<LocalReceipt>).map(
          ({ id, code, quantity, productType, deadline, status }) => ({
            id,
            code,
            quantity,
            productType,
            deadline,
            status,
          }),
        )
      : EMPTY
  } catch {
    cache = EMPTY
  }
  return cache
}

function writeRequests(next: Array<LocalReceipt>) {
  window.localStorage.setItem(REQUESTS_KEY, JSON.stringify(next))
  cache = next
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  const onStorage = (event: StorageEvent) => {
    if (event.key === REQUESTS_KEY) {
      cache = null
      notify()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(notify)
    window.removeEventListener('storage', onStorage)
  }
}

/** Danh sách yêu cầu báo giá đã lưu trên thiết bị này, mới nhất trước. */
export function useQuoteRequests(): Array<LocalReceipt> {
  return useSyncExternalStore(subscribe, readRequests, () => EMPTY)
}

export async function saveQuoteRequest(
  id: string,
  input: QuoteSubmission,
): Promise<SentQuote | 'no-artisans'> {
  const response = await fetch('/api/quotes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, id }),
  })
  if (response.status === 401) {
    window.location.replace('/login')
    throw new Error('Cần đăng nhập để gửi yêu cầu báo giá.')
  }
  if (response.status === 422) return 'no-artisans'
  if (!response.ok) throw new Error('Không gửi được yêu cầu báo giá.')
  const receipt = (await response.json()) as SentQuote
  try {
    cache = null
    writeRequests([
      { ...receipt, status: 'sent' },
      ...readRequests().filter((request) => request.id !== receipt.id),
    ])
  } catch {
    // Máy chủ đã nhận được yêu cầu dù trình duyệt không lưu được biên nhận.
  }
  return receipt
}

/** Nội dung bản nháp gửi lên máy chủ; các ô chưa nhập để trống hoặc `null`. */
export type DraftSubmission = Omit<
  QuoteSubmission,
  'quantity' | 'targetUnitPrice'
> & {
  quantity: number | null
  targetUnitPrice: number | null
}

/**
 * Lưu bản nháp vào tài khoản. Trả về thời điểm lưu, hoặc `'sent'` nếu yêu cầu
 * này đã được gửi (bản nháp không còn sửa được).
 */
export async function saveQuoteDraft(
  id: string,
  input: DraftSubmission,
): Promise<{ savedAt: string } | 'sent'> {
  const response = await fetch('/api/quotes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, id, send: false }),
  })
  if (response.status === 401) {
    window.location.replace('/login')
    throw new Error('Cần đăng nhập để lưu bản nháp.')
  }
  if (response.status === 409) return 'sent'
  if (!response.ok) throw new Error('Không lưu được bản nháp.')
  return (await response.json()) as { savedAt: string }
}

export function removeQuoteRequestReceipt(id: string) {
  try {
    cache = null
    const requests = readRequests()
    const remaining = requests.filter((request) => request.id !== id)
    if (remaining.length !== requests.length) writeRequests(remaining)
  } catch {
    // Yêu cầu đã được xóa trên máy chủ dù trình duyệt không cập nhật được biên nhận.
  }
}

export function clearQuoteRequests() {
  try {
    writeRequests([])
  } catch {
    // Không ghi được thì giữ nguyên danh sách đang hiển thị.
  }
}
