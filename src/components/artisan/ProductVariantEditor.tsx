import { useContext, useId } from 'react'
import {
  MAX_PRODUCT_VARIANTS,
  MAX_STOCK_QUANTITY,
  MAX_UNIT_PRICE,
  STOCK_STATUSES,
} from '#/lib/artisan'
import { FieldErrors } from './field-errors'
import type { ProductVariant } from '#/lib/artisan'

export function ProductVariantEditor({
  variants,
  onChange,
}: {
  variants: Array<ProductVariant>
  onChange: (next: Array<ProductVariant>) => void
}) {
  const group = useId()
  const errors = useContext(FieldErrors)
  const update = (id: string, value: Partial<ProductVariant>) =>
    onChange(
      variants.map((row) => (row.id === id ? { ...row, ...value } : row)),
    )
  return (
    <fieldset className="variant-editor">
      <legend>Bộ / phiên bản</legend>
      <p className="field__hint">
        Ví dụ: Bộ 22 sản phẩm · Trắng, Bộ 36 sản phẩm · Trắng. Mỗi lựa chọn có
        giá và kho riêng; số lượng tính theo bộ hoặc phiên bản, không theo số
        món bên trong.
      </p>
      {variants.map((variant, index) => (
        <div className="variant-editor__row" key={variant.id}>
          <div className="variant-editor__heading">
            <h3>Lựa chọn {index + 1}</h3>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                onChange(variants.filter((row) => row.id !== variant.id))
              }
            >
              Xóa lựa chọn {index + 1}
            </button>
          </div>
          {(['name', 'price', 'stockQuantity'] as const).map((key) => {
            const name =
              key === 'stockQuantity'
                ? `variant-stock-${variant.id}`
                : `variant-${key}-${variant.id}`
            const disabled =
              key === 'stockQuantity' && variant.stockStatus !== 'in-stock'
            const error = disabled ? undefined : errors[name]
            return (
              <div className={error ? 'field is-invalid' : 'field'} key={key}>
                <label htmlFor={`${group}-${name}`}>
                  {key === 'name'
                    ? 'Tên bộ / phiên bản'
                    : key === 'price'
                      ? 'Giá mỗi bộ / phiên bản (₫)'
                      : 'Số lượng sẵn bán'}{' '}
                  · {index + 1}
                </label>
                <input
                  id={`${group}-${name}`}
                  name={name}
                  value={disabled ? '' : (variant[key] ?? '')}
                  disabled={disabled}
                  required={!disabled}
                  type={key === 'name' ? 'text' : 'number'}
                  maxLength={key === 'name' ? 100 : undefined}
                  min={
                    key === 'price'
                      ? 1
                      : key === 'stockQuantity'
                        ? 0
                        : undefined
                  }
                  max={
                    key === 'price'
                      ? MAX_UNIT_PRICE
                      : key === 'stockQuantity'
                        ? MAX_STOCK_QUANTITY
                        : undefined
                  }
                  step={key === 'name' ? undefined : 1}
                  aria-invalid={!!error}
                  aria-describedby={
                    error ? `${group}-${name}-error` : undefined
                  }
                  onChange={(event) =>
                    update(variant.id, {
                      [key]:
                        key === 'name'
                          ? event.target.value
                          : Number(event.target.value),
                    })
                  }
                />
                {error && (
                  <small id={`${group}-${name}-error`} className="field__error">
                    {error}
                  </small>
                )}
              </div>
            )
          })}
          <div className="field">
            <label htmlFor={`${group}-${variant.id}-status`}>
              Tình trạng · {index + 1}
            </label>
            <select
              id={`${group}-${variant.id}-status`}
              value={variant.stockStatus}
              onChange={(event) =>
                update(variant.id, {
                  stockStatus: event.target
                    .value as ProductVariant['stockStatus'],
                  stockQuantity:
                    event.target.value === 'made-to-order'
                      ? null
                      : (variant.stockQuantity ?? 0),
                })
              }
            >
              {Object.entries(STOCK_STATUSES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      ))}
      {variants.length < MAX_PRODUCT_VARIANTS && (
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={() =>
            onChange([
              ...variants,
              {
                id: crypto.randomUUID(),
                name: '',
                price: 0,
                stockStatus: 'in-stock',
                stockQuantity: 0,
              },
            ])
          }
        >
          + Thêm bộ / phiên bản
        </button>
      )}
      {!!variants.length && (
        <p className="field__hint">
          Giá trên danh sách lấy mức thấp nhất. Kho tổng được cộng từ các lựa
          chọn. Xóa lựa chọn sẽ ngừng bán, đơn đã đặt vẫn giữ nguyên.
        </p>
      )}
    </fieldset>
  )
}
