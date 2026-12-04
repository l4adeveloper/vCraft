import { useEffect } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { BatchQr } from '#/components/batch/BatchQr'
import { BatchTimeline } from '#/components/batch/BatchTimeline'
import {
  daysBetween,
  formatDate,
  formatNumber,
  formatPrice,
} from '#/lib/format'
import { imageSrcSet, thumbUrl } from '#/lib/images'
import { usePageView } from '#/lib/track'
import { readPublicBatch } from '#/server/artisan'
import './artisan-catalog.css'
import './batch.css'

/** Trang truy xuất nguồn gốc của một lô. Mã QR in trên sản phẩm trỏ tới đây. */
export const Route = createFileRoute('/batches/$code')({
  // `?qr=1` có trong mã QR in trên sản phẩm, để đếm lượt quét.
  validateSearch: (search: Record<string, unknown>): { qr?: boolean } =>
    search.qr === 1 || search.qr === '1' || search.qr === true
      ? { qr: true }
      : {},
  loader: async ({ params }) => {
    const batch = await readPublicBatch({ data: params.code })
    if (!batch) throw notFound()
    return batch
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          {
            title: `${loaderData.name} — ${loaderData.workshop.name} — vCraft`,
          },
          {
            name: 'description',
            content: `Nhật ký sản xuất lô ${loaderData.code} của ${loaderData.workshop.name}: ${loaderData.journal.map((m) => m.stage).join(', ')}.`,
          },
        ]
      : [{ title: 'Truy xuất nguồn gốc — vCraft' }],
  }),
  component: BatchStory,
})

function BatchStory() {
  const batch = Route.useLoaderData()
  const { qr } = Route.useSearch()
  const navigate = Route.useNavigate()
  usePageView('batch', batch.code, qr)
  // Bỏ `?qr=1` khỏi thanh địa chỉ để đường dẫn khách chia sẻ không bị tính là lượt quét.
  useEffect(() => {
    if (qr) void navigate({ search: {}, replace: true })
  }, [qr, navigate])
  const { workshop, journal, products } = batch
  const first = journal[0]
  const last = journal[journal.length - 1]
  const days = daysBetween(first.date, last.date)
  // Ảnh bìa: ảnh minh chứng mới nhất, nếu không có thì ảnh sản phẩm hoặc ảnh xưởng.
  const cover =
    [...journal]
      .reverse()
      .find((m) => m.photoUrls.length > 0)
      ?.photoUrls.at(0) ??
    products.at(0)?.photoUrl ??
    workshop.photoUrls.at(0)

  return (
    <article className="batch-story shell">
      <header className="batch-story__hero">
        <div className="batch-story__intro">
          <p className="eyebrow">Truy xuất nguồn gốc · Lô {batch.code}</p>
          <h1>{batch.name}</h1>
          <p className="batch-story__lead">
            Làm tại <strong>{workshop.name}</strong>.{' '}
            {journal.length > 1
              ? `${formatNumber(journal.length)} mốc trong ${formatNumber(days)} ngày, từ ${formatDate(first.date)} đến ${formatDate(last.date)}.`
              : `Ghi nhận ngày ${formatDate(first.date)}.`}
          </p>
          <dl className="batch-story__facts">
            <div>
              <dt>Mã lô</dt>
              <dd>{batch.code}</dd>
            </div>
            <div>
              <dt>Xưởng</dt>
              <dd>{workshop.name}</dd>
            </div>
            <div>
              <dt>Sản phẩm cùng lô</dt>
              <dd>{formatNumber(products.length)}</dd>
            </div>
          </dl>
          <p className="published-product__note">
            Nhật ký và ảnh do xưởng ghi lại; tài khoản xưởng đã được Hội làng
            nghề duyệt
          </p>
        </div>
        {cover && (
          <img
            className="batch-story__cover"
            src={cover}
            srcSet={imageSrcSet(cover)}
            sizes="(min-width: 48rem) 50vw, 100vw"
            alt={`Ảnh lô ${batch.name}`}
            referrerPolicy="no-referrer"
          />
        )}
      </header>

      <div className="batch-story__grid">
        <section
          className="published-product__panel"
          aria-labelledby="journey-title"
        >
          <h2 id="journey-title">Hành trình của lô</h2>
          <BatchTimeline journal={journal} batchName={batch.name} />
        </section>

        <aside className="batch-story__side">
          <BatchQr
            code={batch.code}
            url={batch.url}
            qrSvg={batch.qrSvg}
            name={batch.name}
          />
          <section
            className="published-product__panel"
            aria-labelledby="workshop-title"
          >
            <h2 id="workshop-title">{workshop.name}</h2>
            <p>{workshop.history}</p>
            {workshop.certificates && (
              <>
                <h3>Chứng nhận chất lượng</h3>
                <p>{workshop.certificates}</p>
              </>
            )}
            <p>
              <Link to="/products" search={{ workshop: workshop.id }}>
                Xem sản phẩm của xưởng
              </Link>
            </p>
          </section>
        </aside>
      </div>

      {products.length > 0 && (
        <section
          className="batch-story__products"
          aria-labelledby="products-title"
        >
          <h2 id="products-title">Sản phẩm thuộc lô này</h2>
          <ul className="artisan-catalog__grid">
            {products.map((product) => (
              <li key={product.id}>
                <Link to="/products/$id" params={{ id: product.id }}>
                  <img
                    src={thumbUrl(product.photoUrl)}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <h3>{product.name}</h3>
                    <p>{formatPrice(product.price)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {workshop.photoUrls.length > 0 && (
        <section
          className="batch-story__workshop"
          aria-labelledby="workshop-photos-title"
        >
          <h2 id="workshop-photos-title">Xưởng làm ra lô này</h2>
          <div className="published-product__workshop-photos">
            {workshop.photoUrls.map((url, index) => (
              <img
                key={url}
                src={thumbUrl(url)}
                alt={`Ảnh xưởng ${workshop.name} (${index + 1})`}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            ))}
          </div>
        </section>
      )}
    </article>
  )
}
