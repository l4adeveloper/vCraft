import { useState } from 'react'
import {
  Link,
  createFileRoute,
  notFound,
  useHydrated,
} from '@tanstack/react-router'
import { BatchQr } from '#/components/batch/BatchQr'
import { BatchTimeline } from '#/components/batch/BatchTimeline'
import { STOCK_STATUSES } from '#/lib/artisan'
import { formatNumber, formatPrice } from '#/lib/format'
import { imageSrcSet, thumbUrl } from '#/lib/images'
import { retailLimit, stockQuantityLabel } from '#/lib/retail'
import { usePageView } from '#/lib/track'
import { readPublishedProduct } from '#/server/artisan'
import { useExplore } from '#/state/explore'
import { useSessionRole } from '#/state/session'
import { addToCart } from '#/state/cart'
import { ShoppingBag } from '#/components/ui/Icon'
import './artisan-catalog.css'
import './batch.css'

export const Route = createFileRoute('/products_/$id')({
  loader: async ({ params }) => {
    const product = await readPublishedProduct({ data: params.id })
    if (!product) throw notFound()
    return product
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.name} — vCraft`
          : 'Sản phẩm làng nghề — vCraft',
      },
    ],
  }),
  component: PublishedProduct,
})

function PublishedProduct() {
  const hydrated = useHydrated()
  const product = Route.useLoaderData()
  usePageView('product', product.id)
  const { workshop, batch } = product
  const { open } = useExplore()
  const role = useSessionRole()
  const [variantId, setVariantId] = useState(
    product.variants.find((v) => retailLimit(v) > 0)?.id ??
      product.variants.at(0)?.id ??
      null,
  )
  const selected =
    product.variants.find((v) => v.id === variantId) ?? product.variants.at(0)
  const sale = selected ?? product
  const limit = retailLimit(sale)
  const [quantity, setQuantity] = useState(1)
  const [cartMessage, setCartMessage] = useState('')
  const [cartError, setCartError] = useState('')
  const canShop = role !== 'artisan' && role !== 'admin'
  function add() {
    const error = addToCart(
      { productId: product.id, variantId: selected?.id ?? null, quantity },
      limit,
    )
    setCartError(error ?? '')
    setCartMessage(error ? '' : 'Đã thêm vào giỏ hàng')
    return !error
  }
  function buyNow() {
    if (role !== 'customer') {
      if (add()) window.location.assign('/login?redirect=cart')
      return
    }
    open({
      type: 'order',
      product: {
        id: product.id,
        name: product.name,
        price: sale.price,
        photoUrl: product.photoUrl,
        workshopName: workshop.name,
        stockQuantity: sale.stockQuantity,
        limit,
        minOrder: product.minOrder,
        leadTimeDays: product.leadTimeDays,
        madeToOrder: sale.stockStatus === 'made-to-order',
        variantId: selected?.id ?? null,
        variantName: selected?.name ?? null,
        initialQuantity: quantity,
      },
    })
  }

  return (
    <article className="artisan-catalog shell">
      <header className="artisan-catalog__heading">
        <Link to="/products">Sản phẩm làng nghề</Link>
      </header>
      <div className="published-product">
        <img
          className="published-product__photo"
          src={product.photoUrl}
          srcSet={imageSrcSet(product.photoUrl)}
          sizes="(min-width: 45rem) 50vw, 100vw"
          alt={product.name}
          referrerPolicy="no-referrer"
        />
        <div className="published-product__intro">
          <p>
            {workshop.name}
            {product.productType ? ` · ${product.productType}` : ''}
          </p>
          <h1>{product.name}</h1>
          <p>{product.description}</p>
          <p>
            <strong>{formatPrice(sale.price)}</strong> /{' '}
            {selected ? 'bộ hoặc phiên bản' : 'sản phẩm'}
          </p>
          <dl className="published-product__terms">
            <div>
              <dt>Đặt sỉ tối thiểu</dt>
              <dd>{formatNumber(product.minOrder)} sản phẩm</dd>
            </div>
            <div>
              <dt>Tình trạng</dt>
              <dd>
                {
                  STOCK_STATUSES[
                    limit === 0 ? 'out-of-stock' : sale.stockStatus
                  ]
                }
              </dd>
            </div>
            <div>
              <dt>Số lượng sẵn có</dt>
              <dd>
                {stockQuantityLabel(
                  sale,
                  selected ? 'bộ / phiên bản' : 'sản phẩm',
                )}
              </dd>
            </div>
            {product.leadTimeDays !== null && (
              <div>
                <dt>Thời gian làm</dt>
                <dd>Khoảng {formatNumber(product.leadTimeDays)} ngày</dd>
              </div>
            )}
          </dl>
          {!!product.variants.length && (
            <fieldset className="product-options" disabled={!hydrated}>
              <legend>Chọn bộ / phiên bản</legend>
              <div>
                {product.variants.map((variant) => (
                  <label className="product-options__choice" key={variant.id}>
                    <input
                      type="radio"
                      name="product-variant"
                      value={variant.id}
                      checked={selected?.id === variant.id}
                      onChange={() => {
                        setVariantId(variant.id)
                        setQuantity(1)
                        setCartMessage('')
                        setCartError('')
                      }}
                    />
                    <span>
                      {variant.name}
                      {retailLimit(variant) === 0 && <small> · Hết hàng</small>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {canShop ? (
            <>
              <div className="product-quantity">
                <label htmlFor="product-quantity">
                  Số lượng {selected ? 'bộ / phiên bản' : 'sản phẩm'}
                </label>
                <div className="order-stepper">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    disabled={!hydrated || quantity <= 1 || limit === 0}
                    onClick={() => setQuantity((n) => Math.max(1, n - 1))}
                  >
                    −
                  </button>
                  <input
                    id="product-quantity"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={Math.max(1, limit)}
                    value={quantity}
                    disabled={!hydrated || limit === 0}
                    onChange={(event) =>
                      setQuantity(
                        Math.max(
                          1,
                          Math.min(
                            limit,
                            Math.floor(Number(event.target.value) || 1),
                          ),
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    disabled={!hydrated || quantity >= limit}
                    onClick={() => setQuantity((n) => Math.min(limit, n + 1))}
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="published-product__buy">
                <button
                  className="btn btn--ghost"
                  type="button"
                  disabled={!hydrated || limit === 0}
                  onClick={add}
                >
                  <ShoppingBag />
                  Thêm vào giỏ hàng
                </button>
                <button
                  className="btn btn--primary"
                  type="button"
                  disabled={limit === 0 || role === undefined}
                  onClick={buyNow}
                >
                  {limit === 0 ? 'Tạm hết hàng' : 'Mua ngay'}
                </button>
              </div>
              <p
                className="product-cart-feedback"
                role={cartError ? 'alert' : 'status'}
              >
                {cartError || cartMessage}
                {cartMessage && (
                  <>
                    {' '}
                    · <Link to="/cart">Xem giỏ hàng</Link>
                  </>
                )}
              </p>
              {role === 'customer' && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() =>
                    open({
                      type: 'quote',
                      productId: product.id,
                      publishedProductName: product.name,
                      publishedProductType: product.productType ?? undefined,
                    })
                  }
                >
                  Yêu cầu báo giá mua sỉ
                </button>
              )}
            </>
          ) : (
            <p className="published-product__note">
              Sử dụng tài khoản khách hàng để thêm giỏ hoặc đặt mua.
            </p>
          )}
          <p className="published-product__note">
            Mua lẻ: giá niêm yết, xưởng xác nhận rồi giao, thanh toán khi nhận
            hàng. Mua sỉ
            {product.minOrder > 1
              ? ` từ ${formatNumber(product.minOrder)} sản phẩm`
              : ''}
            : gửi yêu cầu để xưởng chào giá riêng
          </p>
        </div>
      </div>
      <div className="published-product__details">
        <section className="published-product__panel">
          <h2>Nhật ký sản xuất</h2>
          <p className="published-product__note">
            Mã lô {batch.code} · {batch.name}. Nhật ký do xưởng cung cấp và dùng
            chung cho mọi sản phẩm cùng lô
          </p>
          <div className="product-batch">
            <BatchQr
              code={batch.code}
              url={batch.url}
              qrSvg={batch.qrSvg}
              name={batch.name}
              className="batch-qr--compact"
            />
            <Link to="/batches/$code" params={{ code: batch.code }}>
              Xem toàn bộ hành trình của lô
            </Link>
          </div>
          <BatchTimeline journal={batch.journal} batchName={batch.name} />
        </section>
        <section className="published-product__panel">
          <h2>Hồ sơ {workshop.name}</h2>
          <h3>Lịch sử gia đình và nghề</h3>
          <p>{workshop.history}</p>
          {workshop.photoUrls.length > 0 && (
            <div className="published-product__workshop-photos">
              {workshop.photoUrls.map((url, index) => (
                <img
                  key={index}
                  src={thumbUrl(url)}
                  alt={`Ảnh xưởng ${workshop.name} (${index + 1})`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ))}
            </div>
          )}
          {workshop.certificates && (
            <>
              <h3>Chứng nhận chất lượng</h3>
              <p className="published-product__note">
                Thông tin chứng nhận do xưởng cung cấp
              </p>
              <p>{workshop.certificates}</p>
            </>
          )}
        </section>
      </div>
    </article>
  )
}
