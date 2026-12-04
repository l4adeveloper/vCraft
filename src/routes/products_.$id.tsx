import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { BatchQr } from '#/components/batch/BatchQr'
import { BatchTimeline } from '#/components/batch/BatchTimeline'
import { formatPrice } from '#/lib/format'
import { imageSrcSet, thumbUrl } from '#/lib/images'
import { readPublishedProduct } from '#/server/artisan'
import { useExplore } from '#/state/explore'
import { useSessionRole } from '#/state/session'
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
  const product = Route.useLoaderData()
  const { workshop, batch } = product
  const { open } = useExplore()
  const isBuyer = useSessionRole() === 'customer'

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
            <strong>{formatPrice(product.price)}</strong> / sản phẩm
          </p>
          {isBuyer && (
            <button
              className="btn btn--primary"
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
