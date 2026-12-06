import { useSyncExternalStore } from 'react'
import { MAX_CART_LINES, cartKey } from '#/lib/cart'
import { MAX_RETAIL_QUANTITY } from '#/lib/retail'
import type { CartLine } from '#/lib/cart'

const KEY = 'vcraft:cart:v1'
const EMPTY: Array<CartLine> = []
let cache: Array<CartLine> | null = null
const listeners = new Set<() => void>()
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
function read(): Array<CartLine> {
  if (cache) return cache
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    const result: Array<CartLine> = []
    if (Array.isArray(raw))
      for (const value of raw.slice(0, MAX_CART_LINES)) {
        const line = value as CartLine | null
        if (
          !line ||
          !uuid.test(line.productId) ||
          (line.variantId !== null && !uuid.test(line.variantId)) ||
          !Number.isInteger(line.quantity) ||
          line.quantity < 1 ||
          line.quantity > MAX_RETAIL_QUANTITY
        )
          continue
        const normalized = {
          productId: line.productId.toLowerCase(),
          variantId: line.variantId?.toLowerCase() ?? null,
          quantity: line.quantity,
        }
        if (!result.some((item) => cartKey(item) === cartKey(normalized)))
          result.push(normalized)
      }
    cache = result
  } catch {
    cache = EMPTY
  }
  return cache
}
function write(lines: Array<CartLine>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines))
  } catch {
    return false
  }
  cache = lines
  listeners.forEach((listener) => listener())
  return true
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) {
      cache = null
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}
export const useCart = () => useSyncExternalStore(subscribe, read, () => EMPTY)

export function addToCart(line: CartLine, limit: number): string | null {
  const lines = read()
  const existing = lines.find((item) => cartKey(item) === cartKey(line))
  const quantity = (existing?.quantity ?? 0) + line.quantity
  if (quantity > limit)
    return `Giỏ đã có ${existing?.quantity ?? 0}. Chỉ có thể mua tối đa ${limit} cho lựa chọn này`
  if (!existing && lines.length >= MAX_CART_LINES)
    return `Giỏ tối đa ${MAX_CART_LINES} lựa chọn. Hãy đặt giỏ hiện tại trước`
  return write(
    existing
      ? lines.map((item) => (item === existing ? { ...item, quantity } : item))
      : [...lines, line],
  )
    ? null
    : 'Không lưu được giỏ hàng. Hãy cho phép trình duyệt lưu dữ liệu'
}
export function setCartQuantity(line: CartLine, quantity: number) {
  return write(
    read().flatMap((item) =>
      cartKey(item) === cartKey(line)
        ? quantity > 0
          ? [
              {
                ...item,
                quantity: Math.min(
                  MAX_RETAIL_QUANTITY,
                  Math.max(1, Math.floor(quantity)),
                ),
              },
            ]
          : []
        : [item],
    ),
  )
}
export function removePurchased(lines: Array<CartLine>) {
  return write(
    read().flatMap((item) => {
      const bought =
        lines.find((line) => cartKey(line) === cartKey(item))?.quantity ?? 0
      return item.quantity > bought
        ? [{ ...item, quantity: item.quantity - bought }]
        : []
    }),
  )
}
