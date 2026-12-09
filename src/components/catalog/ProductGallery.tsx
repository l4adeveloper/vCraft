import { useState } from 'react'
import { cx } from '#/lib/format'
import { imageSrcSet, thumbUrl } from '#/lib/images'

/** Bộ ảnh sản phẩm: ảnh lớn và dải ảnh nhỏ để chuyển; phím trái/phải cũng chuyển ảnh. */
export function ProductGallery({
  name,
  photos,
}: {
  name: string
  photos: Array<string>
}) {
  const [index, setIndex] = useState(0)
  const current = photos[index] ?? photos[0]
  const go = (step: number) =>
    setIndex((value) => (value + step + photos.length) % photos.length)

  return (
    <div
      className="product-gallery"
      onKeyDown={(event) => {
        if (photos.length < 2) return
        if (event.key === 'ArrowRight') go(1)
        if (event.key === 'ArrowLeft') go(-1)
      }}
    >
      <div className="product-gallery__stage">
        <img
          className="published-product__photo"
          src={current}
          srcSet={imageSrcSet(current)}
          sizes="(min-width: 45rem) 50vw, 100vw"
          alt={
            photos.length > 1
              ? `${name}, ảnh ${index + 1}/${photos.length}`
              : name
          }
          referrerPolicy="no-referrer"
        />
        {photos.length > 1 && (
          <>
            <button
              type="button"
              className="product-gallery__nav product-gallery__nav--prev"
              aria-label="Ảnh trước"
              onClick={() => go(-1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="product-gallery__nav product-gallery__nav--next"
              aria-label="Ảnh sau"
              onClick={() => go(1)}
            >
              ›
            </button>
            <span className="product-gallery__count" aria-hidden="true">
              {index + 1}/{photos.length}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <ul className="product-gallery__thumbs" aria-label="Ảnh sản phẩm">
          {photos.map((url, position) => (
            <li key={url}>
              <button
                type="button"
                aria-label={`Xem ảnh ${position + 1}`}
                aria-pressed={position === index}
                className={cx(position === index && 'is-active')}
                onClick={() => setIndex(position)}
              >
                <img src={thumbUrl(url)} alt="" referrerPolicy="no-referrer" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
