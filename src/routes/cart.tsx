import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, useHydrated } from '@tanstack/react-router'
import { ArrowRight, Check } from '#/components/ui/Icon'
import { cartKey } from '#/lib/cart'
import { formatNumber, formatPrice } from '#/lib/format'
import { thumbUrl } from '#/lib/images'
import { useCart, setCartQuantity, removePurchased } from '#/state/cart'
import { useSessionRole } from '#/state/session'
import type { CartItem, CheckoutReceipt } from '#/lib/cart'
import type { RetailContact } from '#/lib/retail'
import type { FormEvent } from 'react'
import './cart.css'

export const Route = createFileRoute('/cart')({
  head: () => ({
    meta: [
      { title: 'Giỏ hàng — vCraft' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Cart,
})

const PENDING_KEY = 'vcraft:checkout-pending:v1'
type Pending = { id: string; items: Array<CartItem>; contact: RetailContact }
function readPending(): Pending | null {
  try {
    const value = JSON.parse(
      sessionStorage.getItem(PENDING_KEY) ?? 'null',
    ) as Partial<Pending> | null
    return value?.id &&
      Array.isArray(value.items) &&
      value.items.length &&
      value.contact
      ? (value as Pending)
      : null
  } catch {
    return null
  }
}
const emptyContact = { name: '', phone: '', address: '', note: '' }

function Cart() {
  const lines = useCart()
  const hydrated = useHydrated()
  const role = useSessionRole()
  const [pending, setPending] = useState<Pending | null>(null)
  const [contact, setContact] = useState<RetailContact>(emptyContact)
  const [items, setItems] = useState<Array<CartItem> | null>(null)
  const [failure, setFailure] = useState('')
  const [loadingError, setLoadingError] = useState('')
  const [checking, setChecking] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const [done, setDone] = useState<CheckoutReceipt | null>(null)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const [restored, setRestored] = useState(false)
  useEffect(() => {
    const saved = readPending()
    if (saved) {
      setPending(saved)
      setContact(saved.contact)
    }
    setRestored(true)
  }, [])
  useEffect(() => {
    if (done) doneHeading.current?.focus()
  }, [done])
  const activeLines = pending?.items ?? lines
  useEffect(() => {
    if (!hydrated || !restored || done) return
    const controller = new AbortController()
    setChecking(true)
    setLoadingError('')
    if (!activeLines.length) {
      setItems([])
      setChecking(false)
      return
    }
    void fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'preview',
        items: activeLines.map(({ productId, variantId, quantity }) => ({
          productId,
          variantId,
          quantity,
        })),
      }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('preview')
        const body = (await response.json()) as { items: Array<CartItem> }
        if (!controller.signal.aborted) setItems(body.items)
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setLoadingError('Chưa kiểm tra được giá và hàng còn lại. Hãy thử lại')
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false)
      })
    return () => controller.abort()
  }, [activeLines, hydrated, restored, refresh, done])
  const displayItems = items?.flatMap((item) => {
    const line = activeLines.find((entry) => cartKey(entry) === cartKey(item))
    return line ? [{ ...item, quantity: line.quantity }] : []
  })
  const synchronized =
    !!items &&
    items.length === activeLines.length &&
    items.every(
      (item, index) =>
        cartKey(item) === cartKey(activeLines[index]) &&
        item.quantity === activeLines[index].quantity,
    )
  const total =
    displayItems?.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    ) ?? 0
  const invalid = displayItems?.some(
    (item) => !item.available || item.quantity > item.limit,
  )
  const locked = busy || !!pending
  function updateQuantity(item: CartItem, quantity: number) {
    if (!setCartQuantity(item, quantity))
      setFailure(
        'Không lưu được giỏ hàng. Kiểm tra quyền lưu dữ liệu của trình duyệt',
      )
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending.current || !items?.length || role !== 'customer') return
    if (!pending && (checking || !synchronized || loadingError)) return
    if (
      !pending &&
      (items.length !== lines.length ||
        items.some(
          (item, index) =>
            cartKey(item) !== cartKey(lines[index]) ||
            item.quantity !== lines[index].quantity,
        ))
    )
      return
    if (!pending && !event.currentTarget.reportValidity()) return
    if (!pending && invalid) return
    if (
      !pending &&
      !/^(?:\+84|0)\d{9}$/.test(contact.phone.replace(/[\s.-]/g, ''))
    ) {
      setFailure('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0 hoặc +84')
      document.getElementById('cart-phone')?.focus()
      return
    }
    const request = pending ?? { id: crypto.randomUUID(), items, contact }
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(request))
    } catch {
      setFailure(
        'Không lưu được phiên đặt hàng. Hãy cho phép trình duyệt lưu dữ liệu rồi thử lại',
      )
      return
    }
    setPending(request)
    sending.current = true
    setBusy(true)
    setFailure('')
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'place',
          id: request.id,
          contact: request.contact,
          items: request.items.map(
            ({ productId, variantId, quantity, unitPrice }) => ({
              productId,
              variantId,
              quantity,
              unitPrice,
            }),
          ),
        }),
      })
      const body = (await response
        .json()
        .catch(() => ({}))) as Partial<CheckoutReceipt> & { issue?: string }
      if (response.ok && body.orders?.length) {
        removePurchased(request.items)
        sessionStorage.removeItem(PENDING_KEY)
        setPending(null)
        setDone(body as CheckoutReceipt)
      } else if (response.status === 401) {
        window.location.assign('/login?redirect=cart')
      } else if (response.status >= 500) {
        setFailure(
          'Chưa xác định được đơn đã gửi thành công hay chưa. Bấm “Kiểm tra lại đơn” để tiếp tục với cùng mã, không tạo đơn trùng',
        )
      } else {
        sessionStorage.removeItem(PENDING_KEY)
        setPending(null)
        setFailure(
          response.status === 409
            ? body.issue === 'price'
              ? 'Giá vừa thay đổi. Giỏ đã cập nhật giá mới; hãy xem lại trước khi đặt'
              : 'Có lựa chọn đã hết hàng hoặc thay đổi. Chỉnh lại giỏ rồi đặt lại'
            : 'Chưa đặt được giỏ. Kiểm tra thông tin người nhận và thử lại',
        )
        setRefresh((value) => value + 1)
      }
    } catch {
      setFailure(
        'Kết nối bị gián đoạn. Bấm “Kiểm tra lại đơn” để tiếp tục với cùng mã, không tạo đơn trùng',
      )
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  if (!hydrated || !restored)
    return (
      <div className="cart-page shell" role="status">
        Đang tải giỏ hàng…
      </div>
    )
  if (done)
    return (
      <div className="cart-page shell cart-done">
        <Check size={32} />
        <h1 ref={doneHeading} tabIndex={-1}>
          Đã gửi đơn đến các xưởng
        </h1>
        <p>
          Mã giỏ <strong>{done.code}</strong> ·{' '}
          {formatNumber(done.orders.length)} dòng đơn ·{' '}
          {formatPrice(done.total)}
        </p>
        <ul className="cart-receipt">
          {done.orders.map((order) => (
            <li key={order.id}>
              <div>
                <strong>
                  {order.quantity} × {order.productName}
                </strong>
                {order.variantName && <p>{order.variantName}</p>}
                <p>
                  {order.workshopName} · {order.code}
                </p>
              </div>
              <strong>{formatPrice(order.total)}</strong>
            </li>
          ))}
        </ul>
        <p>
          Mỗi xưởng sẽ xác nhận và hẹn ngày giao cho phần đơn của mình. Thanh
          toán khi nhận hàng.
        </p>
        <div className="cart-actions">
          <Link
            to="/account"
            search={{ tab: 'orders' }}
            className="btn btn--primary"
          >
            Theo dõi đơn hàng <ArrowRight />
          </Link>
          <Link to="/products" className="btn btn--ghost">
            Tiếp tục chọn gốm
          </Link>
        </div>
      </div>
    )
  if (!activeLines.length)
    return (
      <div className="cart-page shell cart-empty">
        <h1>Giỏ hàng của bạn</h1>
        <p>
          Bạn chưa chọn sản phẩm nào. Ghé các xưởng và tìm một món gốm cho mình.
        </p>
        <Link to="/products" className="btn btn--primary">
          Khám phá sản phẩm <ArrowRight />
        </Link>
      </div>
    )
  return (
    <div className="cart-page shell">
      <header className="cart-heading">
        <div>
          <h1>Giỏ hàng của bạn</h1>
          <p>
            {formatNumber(activeLines.length)} lựa chọn · Đặt một lượt, giao từ
            từng xưởng
          </p>
        </div>
        <Link to="/products">Chọn thêm sản phẩm</Link>
      </header>
      {pending && (
        <p className="cart-notice" role="status">
          Đang giữ phiên đặt hàng {`GH-${pending.id.slice(0, 8).toUpperCase()}`}
          . Kiểm tra lại đơn trước khi thay đổi giỏ để tránh đặt trùng.
        </p>
      )}
      {failure && (
        <p className="form-alert" role="alert">
          {failure}
        </p>
      )}
      {loadingError && (
        <div role="alert">
          <p>{loadingError}</p>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setRefresh((value) => value + 1)}
          >
            Thử lại
          </button>
        </div>
      )}
      {!!items && (
        <p className="cart-checking" role="status">
          {checking ? 'Đang kiểm tra giá và hàng còn lại…' : null}
        </p>
      )}
      {!displayItems ? (
        <p role="status">Đang kiểm tra giá và hàng còn lại…</p>
      ) : (
        <div className="cart-layout">
          <section className="cart-lines" aria-label="Sản phẩm trong giỏ">
            {Array.from(
              new Set(displayItems.map((item) => item.workshopId)),
            ).map((workshop) => (
              <section className="cart-workshop" key={workshop}>
                <h2>
                  {displayItems.find((item) => item.workshopId === workshop)
                    ?.workshopName || 'Sản phẩm cần kiểm tra lại'}
                </h2>
                <ul>
                  {displayItems
                    .filter((item) => item.workshopId === workshop)
                    .map((item) => (
                      <li className="cart-line" key={cartKey(item)}>
                        {item.photoUrl && (
                          <img
                            src={thumbUrl(item.photoUrl)}
                            alt=""
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="cart-line__content">
                          <Link
                            to="/products/$id"
                            params={{ id: item.productId }}
                          >
                            {item.name}
                          </Link>
                          {item.variantName && <p>{item.variantName}</p>}
                          <p>
                            {item.unitPrice > 0
                              ? `${formatPrice(item.unitPrice)} / ${item.variantId ? 'bộ hoặc phiên bản' : 'sản phẩm'}`
                              : 'Chưa xác định giá'}
                          </p>
                          <p className="cart-line__stock">
                            {item.reason ??
                              (item.limit === 0
                                ? 'Tạm hết hàng'
                                : item.madeToOrder
                                  ? 'Làm theo đơn'
                                  : item.stockQuantity === null
                                    ? 'Xưởng chưa cập nhật số lượng'
                                    : `Còn ${formatNumber(item.stockQuantity)} ${item.variantId ? 'bộ / phiên bản' : 'sản phẩm'}`)}
                          </p>
                          {item.quantity > item.limit && item.available && (
                            <p className="form-alert">
                              Chỉ đặt được tối đa {item.limit}. Hãy giảm số
                              lượng hoặc xóa lựa chọn này.
                            </p>
                          )}
                          <div className="cart-line__controls">
                            <label>
                              Số lượng{' '}
                              <input
                                aria-label={`Số lượng ${item.name}${item.variantName ? ` · ${item.variantName}` : ''}`}
                                type="number"
                                min={1}
                                max={Math.max(1, item.limit)}
                                value={item.quantity}
                                disabled={locked}
                                onChange={(event) =>
                                  updateQuantity(
                                    item,
                                    Math.max(
                                      1,
                                      Number(event.target.value) || 1,
                                    ),
                                  )
                                }
                              />
                            </label>
                            <button
                              type="button"
                              className="text-button"
                              disabled={locked}
                              onClick={() => updateQuantity(item, 0)}
                              aria-label={`Xóa ${item.name}${item.variantName ? ` · ${item.variantName}` : ''}`}
                            >
                              Xóa
                            </button>
                            <strong>
                              {formatPrice(item.unitPrice * item.quantity)}
                            </strong>
                          </div>
                        </div>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </section>
          <form className="cart-checkout" onSubmit={submit} noValidate>
            <h2>Thông tin nhận hàng</h2>
            <fieldset disabled={locked}>
              {(['name', 'phone', 'address', 'note'] as const).map((name) => (
                <div className="field" key={name}>
                  <label htmlFor={`cart-${name}`}>
                    {name === 'name'
                      ? 'Họ và tên người nhận'
                      : name === 'phone'
                        ? 'Số điện thoại'
                        : name === 'address'
                          ? 'Địa chỉ nhận hàng'
                          : 'Ghi chú cho các xưởng (không bắt buộc)'}
                  </label>
                  {name === 'address' || name === 'note' ? (
                    <textarea
                      id={`cart-${name}`}
                      value={contact[name]}
                      required={name === 'address'}
                      minLength={name === 'address' ? 5 : undefined}
                      maxLength={name === 'address' ? 300 : 500}
                      rows={3}
                      autoComplete={
                        name === 'address' ? 'street-address' : undefined
                      }
                      onChange={(event) =>
                        setContact({ ...contact, [name]: event.target.value })
                      }
                    />
                  ) : (
                    <input
                      id={`cart-${name}`}
                      value={contact[name]}
                      type={name === 'phone' ? 'tel' : 'text'}
                      required
                      minLength={name === 'name' ? 2 : 9}
                      maxLength={name === 'name' ? 120 : 32}
                      autoComplete={name === 'name' ? 'name' : 'tel'}
                      onChange={(event) =>
                        setContact({ ...contact, [name]: event.target.value })
                      }
                    />
                  )}
                </div>
              ))}
            </fieldset>
            <dl className="cart-totals">
              <div>
                <dt>Tạm tính sản phẩm</dt>
                <dd>{formatPrice(total)}</dd>
              </div>
              <div>
                <dt>Thanh toán</dt>
                <dd>Khi nhận hàng</dd>
              </div>
            </dl>
            <p className="cart-checkout__note">
              Xưởng sẽ xác nhận lịch giao và phí vận chuyển (nếu có) trước khi
              giao. Tạm tính chưa gồm phí vận chuyển.
            </p>
            {role === 'customer' ? (
              <button
                type="submit"
                className="btn btn--primary btn--block"
                disabled={
                  busy ||
                  (!pending &&
                    (checking || !synchronized || !!loadingError || !!invalid))
                }
              >
                {busy
                  ? 'Đang gửi đơn…'
                  : pending
                    ? 'Kiểm tra lại đơn'
                    : `Đặt hàng · ${formatPrice(total)}`}
                <ArrowRight />
              </button>
            ) : role === null ? (
              <Link
                className="btn btn--primary btn--block"
                to="/login"
                search={{ redirect: 'cart' }}
              >
                Đăng nhập để đặt giỏ hàng
              </Link>
            ) : role ? (
              <p className="cart-notice">
                Hãy dùng tài khoản khách hàng để đặt mua.
              </p>
            ) : (
              <p role="status">Đang kiểm tra tài khoản…</p>
            )}
          </form>
        </div>
      )}
    </div>
  )
}
