export const MAX_CART_LINES = 30
export interface CartLine {
  productId: string
  variantId: string | null
  quantity: number
}
export const cartKey = (line: Pick<CartLine, 'productId' | 'variantId'>) =>
  `${line.productId}:${line.variantId ?? 'base'}`

export interface CartItem extends CartLine {
  name: string
  variantName: string | null
  photoUrl: string
  workshopName: string
  workshopId: string
  unitPrice: number
  limit: number
  stockQuantity: number | null
  madeToOrder: boolean
  available: boolean
  reason: string | null
}
export interface CheckoutReceipt {
  id: string
  code: string
  total: number
  orders: Array<{
    id: string
    code: string
    productName: string
    variantName: string | null
    workshopName: string
    quantity: number
    total: number
  }>
}
