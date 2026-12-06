import { useEffect, useRef, useState } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { ArrowRight, Check } from '#/components/ui/Icon'
import { formatNumber, formatPrice } from '#/lib/format'
import { thumbUrl } from '#/lib/images'
import { useExplore } from '#/state/explore'
import type { FormEvent } from 'react'

/** Sản phẩm khách đang đặt mua lẻ, lấy từ trang sản phẩm. */
export interface OrderProduct {
  id: string
  name: string
  price: number
  photoUrl: string
  workshopName: string
  /** Toàn bộ hàng sẵn có, không bị giới hạn bởi số lượng tối đa mỗi đơn. */
  stockQuantity: number | null
  /** Số lượng tối đa đặt lẻ được (theo hàng sẵn có). */
  limit: number
  minOrder: number
  leadTimeDays: number | null
  madeToOrder: boolean
  variantId?: string | null
  variantName?: string | null
  initialQuantity?: number
}

type Field = 'name' | 'phone' | 'address' | 'note'
type Errors = Partial<Record<Field | 'quantity', string>>

function validate(
  values: Record<Field, string>,
  quantity: number,
  limit: number,
  unit: string,
) {
  const errors: Errors = {}
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > limit)
    errors.quantity = `Chọn từ 1 đến ${formatNumber(limit)} ${unit}`
  if (values.name.trim().length < 2) errors.name = 'Nhập họ tên người nhận'
  if (!/^(?:\+84|0)\d{9}$/.test(values.phone.replace(/[\s.-]/g, '')))
    errors.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0 hoặc +84'
  if (values.address.trim().length < 5)
    errors.address = 'Nhập địa chỉ nhận hàng đầy đủ'
  return errors
}

/** Form đặt mua lẻ ở giá niêm yết: đơn đi thẳng đến xưởng đăng sản phẩm. */
export function OrderSheet({ product }: { product: OrderProduct }) {
  const { close } = useExplore()
  const router = useRouter()
  const [quantity, setQuantity] = useState(product.initialQuantity ?? 1)
  const [unitPrice, setUnitPrice] = useState(product.price)
  const [values, setValues] = useState<Record<Field, string>>({
    name: '',
    phone: '',
    address: '',
    note: '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState('')
  const [code, setCode] = useState<string | null>(null)
  const orderId = useRef<string | null>(null)
  const doneHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (code) doneHeading.current?.focus()
  }, [code])

  const total = unitPrice * quantity
  const unit = product.variantName ? 'bộ / phiên bản' : 'sản phẩm'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const found = validate(values, quantity, product.limit, unit)
    setErrors(found)
    setFailure('')
    const first = (['quantity', 'name', 'phone', 'address'] as const).find(
      (field) => found[field],
    )
    if (first) {
      document.getElementById(`order-${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      orderId.current ??= crypto.randomUUID()
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'place',
          id: orderId.current,
          productId: product.id,
          variantId: product.variantId,
          unitPrice,
          quantity,
          contact: values,
        }),
      })
      const body = (await response.json().catch(() => ({}))) as {
        code?: string
        limit?: number
        issue?: string
        unitPrice?: number
      }
      if (response.status === 401) {
        window.location.replace('/login')
      } else if (response.ok && body.code) {
        setCode(body.code)
        void router.invalidate().catch(() => {})
      } else if (
        response.status === 409 &&
        body.issue === 'price' &&
        body.unitPrice
      ) {
        setUnitPrice(body.unitPrice)
        setFailure(
          'Giá vừa thay đổi. Kiểm tra tạm tính mới rồi bấm đặt mua để xác nhận',
        )
      } else if (response.status === 409 && body.limit !== undefined) {
        void router.invalidate().catch(() => {})
        setFailure(
          body.limit
            ? `Xưởng chỉ còn ${formatNumber(body.limit)} ${unit}. Giảm số lượng rồi đặt lại`
            : 'Sản phẩm vừa hết hàng',
        )
      } else if (response.status === 404) {
        setFailure('Sản phẩm không còn được bán')
      } else {
        setFailure('Chưa đặt được đơn. Kiểm tra thông tin và thử lại')
      }
    } catch {
      setFailure('Không thể kết nối. Vui lòng thử lại')
    } finally {
      setSending(false)
    }
  }

  if (code) {
    return (
      <div className="sheet quote-done">
        <span className="quote-done__mark" aria-hidden="true">
          <Check size={28} />
        </span>
        <h2
          id="overlay-title"
          className="sheet__title"
          tabIndex={-1}
          ref={doneHeading}
        >
          Đã gửi đơn đến {product.workshopName}
        </h2>
        <p className="sheet__summary">
          Mã đơn <strong className="quote-done__code">{code}</strong>
        </p>
        <dl className="facts">
          <div>
            <dt>Sản phẩm</dt>
            <dd>
              {formatNumber(quantity)} × {product.name}
              {product.variantName && <> · {product.variantName}</>}
            </dd>
          </div>
          <div>
            <dt>Tạm tính</dt>
            <dd>{formatPrice(total)}</dd>
          </div>
        </dl>
        <p className="notice">
          Xưởng sẽ xác nhận và hẹn ngày giao. Bạn theo dõi đơn và nhận thông báo
          trong{' '}
          <Link to="/account" onClick={close}>
            tài khoản của mình
          </Link>
          . Thanh toán khi nhận hàng
        </p>
        <div className="quote-done__actions">
          <button type="button" className="btn btn--primary" onClick={close}>
            Đóng
          </button>
        </div>
      </div>
    )
  }

  const field = (name: Field, label: string, extra: object = {}) => (
    <div
      className={errors[name as keyof Errors] ? 'field is-invalid' : 'field'}
    >
      <label htmlFor={`order-${name}`}>{label}</label>
      {name === 'note' || name === 'address' ? (
        <textarea
          id={`order-${name}`}
          rows={name === 'note' ? 2 : 2}
          value={values[name]}
          onChange={(event) =>
            setValues((current) => ({ ...current, [name]: event.target.value }))
          }
          {...extra}
        />
      ) : (
        <input
          id={`order-${name}`}
          value={values[name]}
          onChange={(event) =>
            setValues((current) => ({ ...current, [name]: event.target.value }))
          }
          {...extra}
        />
      )}
      {errors[name as keyof Errors] && (
        <p className="field__error">{errors[name as keyof Errors]}</p>
      )}
    </div>
  )

  return (
    <form className="sheet quote" onSubmit={submit} noValidate>
      <header className="sheet__head">
        <h2 id="overlay-title" className="sheet__title">
          Đặt mua lẻ
        </h2>
        <p className="sheet__summary">
          Giá niêm yết của xưởng, thanh toán khi nhận hàng
        </p>
      </header>

      <div className="order-item">
        <img
          src={thumbUrl(product.photoUrl)}
          alt=""
          referrerPolicy="no-referrer"
        />
        <div>
          <strong>{product.name}</strong>
          {product.variantName && <p>{product.variantName}</p>}
          <p>
            {product.workshopName} · {formatPrice(unitPrice)} /{' '}
            {product.variantName ? 'bộ hoặc phiên bản' : 'sản phẩm'}
          </p>
          {product.madeToOrder && (
            <p>
              Làm theo đơn
              {product.leadTimeDays !== null &&
                `, khoảng ${formatNumber(product.leadTimeDays)} ngày`}
            </p>
          )}
        </div>
      </div>

      {failure && (
        <p className="form-alert" role="alert">
          {failure}
        </p>
      )}

      <fieldset className="quote__group" disabled={sending}>
        <legend>Số lượng</legend>
        {!product.madeToOrder && (
          <p className="field__hint">
            Số lượng sẵn có:{' '}
            {product.stockQuantity === null
              ? 'Xưởng chưa cập nhật'
              : `${formatNumber(product.stockQuantity)} ${product.variantName ? 'bộ / phiên bản' : 'sản phẩm'}`}
          </p>
        )}
        <div className={errors.quantity ? 'field is-invalid' : 'field'}>
          <label htmlFor="order-quantity">
            Số lượng đặt mua (tối đa {formatNumber(product.limit)} mỗi đơn)
          </label>
          <div className="order-stepper">
            <button
              type="button"
              aria-label="Giảm số lượng"
              disabled={quantity <= 1}
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
            >
              −
            </button>
            <input
              id="order-quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={product.limit}
              value={quantity}
              onChange={(event) =>
                setQuantity(Math.floor(Number(event.target.value) || 1))
              }
            />
            <button
              type="button"
              aria-label="Tăng số lượng"
              disabled={quantity >= product.limit}
              onClick={() =>
                setQuantity((value) => Math.min(product.limit, value + 1))
              }
            >
              +
            </button>
          </div>
          {errors.quantity && <p className="field__error">{errors.quantity}</p>}
          {product.minOrder > 1 && (
            <p className="field__hint">
              Cần từ {formatNumber(product.minOrder)} {unit} trở lên? Gửi yêu
              cầu báo giá sỉ để xưởng chào giá riêng
            </p>
          )}
        </div>
        <p className="order-total" aria-live="polite">
          Tạm tính <strong>{formatPrice(total)}</strong>
        </p>
      </fieldset>

      <fieldset className="quote__group" disabled={sending}>
        <legend>Giao đến</legend>
        <div className="quote__pair">
          {field('name', 'Họ và tên người nhận', { autoComplete: 'name' })}
          {field('phone', 'Số điện thoại', {
            type: 'tel',
            autoComplete: 'tel',
          })}
        </div>
        {field('address', 'Địa chỉ nhận hàng', {
          autoComplete: 'street-address',
          maxLength: 300,
        })}
        {field('note', 'Ghi chú cho xưởng (không bắt buộc)', {
          maxLength: 500,
        })}
      </fieldset>

      <div className="sheet__actions">
        <button
          type="submit"
          className="btn btn--primary btn--block"
          disabled={sending}
        >
          {sending ? 'Đang gửi đơn…' : `Đặt mua · ${formatPrice(total)}`}
          {sending ? null : <ArrowRight />}
        </button>
      </div>
    </form>
  )
}
