import { useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { UploadedPhoto } from '#/components/ui/UploadedPhoto'
import { STOCK_STATUSES } from '#/lib/artisan'
import { cx, formatDate, formatNumber, formatPrice } from '#/lib/format'
import { imageSrcSet, thumbUrl } from '#/lib/images'
import { formatWorkshopHours } from '#/lib/workshop-hours'
import { readPublicWorkshop } from '#/server/artisan'
import './artisan-catalog.css'
import './workshops.css'

/** Trang riêng của một hộ: câu chuyện nghề, xưởng, sản phẩm và các lô. */
export const Route = createFileRoute('/workshops_/$id')({
  loader: async ({ params }) => {
    const workshop = await readPublicWorkshop({ data: params.id })
    if (!workshop) throw notFound()
    return workshop
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.name} — vCraft` },
          { name: 'description', content: loaderData.history.slice(0, 160) },
        ]
      : [{ title: 'Hộ làm nghề — vCraft' }],
  }),
  component: WorkshopPageView,
})

function WorkshopPageView() {
  const workshop = Route.useLoaderData()
  const [photo, setPhoto] = useState(0)
  const photos = workshop.photoUrls
  const hours = workshop.openingHours?.appointmentOnly
    ? 'Đón khách theo hẹn trước'
    : formatWorkshopHours(workshop.openingHours)
  const directions = workshop.position
    ? `https://www.openstreetmap.org/?mlat=${workshop.position[0]}&mlon=${workshop.position[1]}#map=18/${workshop.position[0]}/${workshop.position[1]}`
    : null

  return (
    <article className="artisan-catalog workshop-page shell">
      <header className="artisan-catalog__heading">
        <Link to="/workshops">Các hộ làm nghề</Link>
      </header>

      <section className="workshop-page__hero">
        <div className="workshop-page__gallery">
          {photos.length ? (
            <>
              <img
                className="workshop-page__main"
                src={photos[photo]}
                srcSet={imageSrcSet(photos[photo])}
                sizes="(min-width: 64rem) 55vw, 100vw"
                alt={`Xưởng ${workshop.name}, ảnh ${photo + 1}`}
                referrerPolicy="no-referrer"
              />
              {photos.length > 1 && (
                <ul className="workshop-page__thumbs" aria-label="Ảnh xưởng">
                  {photos.map((url, index) => (
                    <li key={url}>
                      <button
                        type="button"
                        aria-label={`Xem ảnh ${index + 1}`}
                        aria-pressed={index === photo}
                        className={cx(index === photo && 'is-active')}
                        onClick={() => setPhoto(index)}
                      >
                        <img
                          src={thumbUrl(url)}
                          alt=""
                          referrerPolicy="no-referrer"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : workshop.coverUrl ? (
            <UploadedPhoto
              url={workshop.coverUrl}
              alt=""
              sizes="(min-width: 64rem) 55vw, 100vw"
              className="workshop-page__main"
            />
          ) : null}
        </div>

        <div className="workshop-page__intro">
          <p className="workshop-page__eyebrow">Hộ làm nghề Bát Tràng</p>
          <h1>{workshop.name}</h1>
          {workshop.artisanName && (
            <p className="workshop-page__artisan">{workshop.artisanName}</p>
          )}
          {workshop.productTypes.length > 0 && (
            <ul className="workshop-page__types" aria-label="Nhận làm">
              {workshop.productTypes.map((type) => (
                <li key={type}>
                  <Link to="/workshops" search={{ type }}>
                    {type}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <dl className="workshop-page__facts">
            <div>
              <dt>Sản phẩm</dt>
              <dd>{formatNumber(workshop.productCount)}</dd>
            </div>
            <div>
              <dt>Lô có nhật ký</dt>
              <dd>{formatNumber(workshop.batchCount)}</dd>
            </div>
          </dl>
          <div className="workshop-page__actions">
            <a className="btn btn--primary" href="#workshop-products">
              Xem sản phẩm
            </a>
            {directions && (
              <a
                className="btn btn--ghost"
                href={directions}
                target="_blank"
                rel="noreferrer"
              >
                Chỉ đường tới xưởng
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="workshop-page__columns">
        <section className="published-product__panel workshop-page__story">
          <h2>Câu chuyện làm nghề</h2>
          {workshop.history.split(/\n+/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          {workshop.certificates && (
            <>
              <h3>Chứng nhận chất lượng</h3>
              <p>{workshop.certificates}</p>
            </>
          )}
        </section>

        <aside className="published-product__panel workshop-page__visit">
          <h2>Ghé thăm xưởng</h2>
          <dl>
            <div>
              <dt>Địa chỉ</dt>
              <dd>{workshop.address ?? 'Xưởng chưa công bố địa chỉ'}</dd>
            </div>
            <div>
              <dt>Giờ đón khách</dt>
              <dd>{hours ?? 'Chưa có lịch cố định, liên hệ trước khi đến'}</dd>
            </div>
            {workshop.experience && (
              <div>
                <dt>Trải nghiệm cho khách</dt>
                <dd>{workshop.experience}</dd>
              </div>
            )}
          </dl>
          {workshop.position && (
            <Link className="link-arrow" to="/home" hash="map">
              Xem trên bản đồ làng nghề
            </Link>
          )}
        </aside>
      </div>

      <section
        className="workshop-page__section"
        id="workshop-products"
        aria-labelledby="workshop-products-title"
      >
        <header className="workshop-page__section-head">
          <h2 id="workshop-products-title">Sản phẩm của xưởng</h2>
          {workshop.productCount > workshop.products.length && (
            <Link to="/products" search={{ workshop: workshop.id }}>
              Xem tất cả {formatNumber(workshop.productCount)} sản phẩm
            </Link>
          )}
        </header>
        {workshop.products.length ? (
          <ul className="artisan-catalog__grid">
            {workshop.products.map((product) => (
              <li key={product.id}>
                <Link to="/products/$id" params={{ id: product.id }}>
                  <img
                    src={thumbUrl(product.photoUrl)}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <h2>{product.name}</h2>
                    <p>
                      {product.productType ?? 'Chưa phân loại'} ·{' '}
                      {STOCK_STATUSES[product.stockStatus]}
                    </p>
                    <strong>{formatPrice(product.price)}</strong>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="notice">Xưởng chưa đăng sản phẩm</p>
        )}
      </section>

      {workshop.batches.length > 0 && (
        <section
          className="workshop-page__section"
          aria-labelledby="workshop-batches-title"
        >
          <header className="workshop-page__section-head">
            <h2 id="workshop-batches-title">Nhật ký các lô sản xuất</h2>
            <p>Mỗi lô có mã QR in trên sản phẩm; mở lô để xem từng công đoạn</p>
          </header>
          <ul className="workshop-page__batches">
            {workshop.batches.map((batch) => (
              <li key={batch.code}>
                <Link to="/batches/$code" params={{ code: batch.code }}>
                  {batch.coverUrl && (
                    <img
                      src={thumbUrl(batch.coverUrl)}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div>
                    <strong>{batch.name}</strong>
                    <span>
                      {batch.code} · {formatNumber(batch.milestones)} công đoạn
                      · {formatNumber(batch.productCount)} sản phẩm
                    </span>
                    {batch.startedAt && batch.finishedAt && (
                      <span>
                        {formatDate(batch.startedAt)} –{' '}
                        {formatDate(batch.finishedAt)}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}
