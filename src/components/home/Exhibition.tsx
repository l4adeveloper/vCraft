import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, ArrowUpRight } from '#/components/ui/Icon'
import { MaskReveal, Reveal } from '#/components/ui/Reveal'
import { SectionTitle } from '#/components/ui/SectionTitle'
import { UploadedPhoto } from '#/components/ui/UploadedPhoto'
import { cx, formatNumber, formatPrice, pad2 } from '#/lib/format'
import { DUR, EASE_OUT } from '#/lib/motion'
import { useCatalog } from '#/lib/use-catalog'
import type { ShowcaseProduct } from '#/lib/artisan'

const itemTransition = { duration: DUR.swap + 0.1, ease: EASE_OUT }
const ALL = 'all'
const UNSORTED = 'Chưa phân loại'

function typeOf(product: ShowcaseProduct) {
  return product.productType ?? UNSORTED
}

/**
 * Lưới trưng bày sản phẩm mới nhất do các xưởng đăng: mọi ô vuông và bằng
 * nhau; khi xem "Tất cả", sản phẩm đầu tiên chiếm ô lớn 2 × 2 làm tâm điểm.
 */
export function Exhibition({
  products,
  total,
}: {
  products: Array<ShowcaseProduct>
  total: number
}) {
  const [filter, setFilter] = useState<string>(ALL)

  // Chỉ hiện các nhóm đang có sản phẩm, theo thứ tự của danh mục báo giá.
  const catalog = useCatalog()
  const filters = useMemo(() => {
    const present = new Set(products.map(typeOf))
    const ordered = [...catalog.productTypes, UNSORTED]
    // Loại không còn trong danh mục vẫn lọc được, xếp sau cùng.
    const extra = [...present].filter((type) => !ordered.includes(type))
    return [ALL, ...[...ordered, ...extra].filter((t) => present.has(t))]
  }, [products, catalog.productTypes])

  const visible = useMemo(
    () =>
      filter === ALL
        ? products
        : products.filter((product) => typeOf(product) === filter),
    [filter, products],
  )

  const countFor = (id: string) =>
    id === ALL
      ? products.length
      : products.filter((product) => typeOf(product) === id).length

  const workshopCount = new Set(products.map(({ workshopId }) => workshopId))
    .size

  return (
    <section
      className="exhibit"
      id="exhibition"
      aria-labelledby="exhibit-title"
    >
      <div className="shell">
        <header className="exhibit__head">
          <SectionTitle
            id="exhibit-title"
            eyebrow="Triển lãm"
            lines={[
              <>Phòng trưng bày</>,
              <>
                <em>mùa lửa này</em>
              </>,
            ]}
          />
          <Reveal delay={0.1} className="exhibit__intro">
            <p>
              {products.length
                ? `${formatNumber(products.length)} sản phẩm mới nhất từ ${formatNumber(workshopCount)} xưởng. Chọn một sản phẩm để xem giá, xưởng làm ra nó và nhật ký lô sản xuất`
                : 'Các sản phẩm do xưởng đăng sẽ được trưng bày tại đây'}
            </p>
          </Reveal>
        </header>

        {filters.length > 2 && (
          <div
            className="filters"
            role="group"
            aria-label="Lọc sản phẩm theo phân loại"
          >
            {filters.map((id) => {
              const active = id === filter
              return (
                <button
                  key={id}
                  type="button"
                  className={cx('filter', active && 'is-active')}
                  aria-pressed={active}
                  onClick={() => setFilter(id)}
                >
                  {id === ALL ? 'Tất cả' : id}
                  <sup>{pad2(countFor(id))}</sup>
                  {active ? (
                    <motion.span
                      layoutId="filter-mark"
                      className="filter__mark"
                      transition={{ duration: 0.35, ease: EASE_OUT }}
                    />
                  ) : null}
                </button>
              )
            })}
          </div>
        )}
        <p className="sr-only" role="status">
          Đang hiển thị {visible.length} sản phẩm
        </p>

        {products.length === 0 ? (
          <p className="empty">
            Chưa có sản phẩm nào được đăng. Nghệ nhân đã được duyệt đăng sản
            phẩm trong khu làm việc của xưởng
          </p>
        ) : (
          <ul className="pieces">
            <AnimatePresence mode="popLayout" initial={false}>
              {visible.map((product, position) => (
                <motion.li
                  key={product.id}
                  layout="position"
                  className={cx(
                    'piece',
                    filter === ALL && position === 0 && 'piece--feature',
                  )}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={itemTransition}
                >
                  <PieceCard
                    product={product}
                    number={products.indexOf(product) + 1}
                    feature={filter === ALL && position === 0}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}

        <div className="exhibit__foot">
          <p className="exhibit__note">
            {total > products.length
              ? `Đang trưng bày ${formatNumber(products.length)} trong ${formatNumber(total)} sản phẩm`
              : 'Giá do xưởng niêm yết cho mỗi sản phẩm; đặt số lượng lớn qua yêu cầu báo giá'}
          </p>
          <Link className="link-arrow" to="/products">
            Xem tất cả sản phẩm
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </section>
  )
}

function PieceCard({
  product,
  number,
  feature,
}: {
  product: ShowcaseProduct
  number: number
  feature: boolean
}) {
  return (
    <article className="piece__card">
      <div className="piece__frame">
        <MaskReveal>
          <UploadedPhoto
            url={product.photoUrl}
            alt={product.name}
            sizes={
              feature
                ? '(min-width: 64rem) 50vw, 100vw'
                : '(min-width: 64rem) 25vw, 50vw'
            }
          />
        </MaskReveal>
        <span className="piece__cue" aria-hidden="true">
          Xem sản phẩm
          <ArrowUpRight size={16} />
        </span>
      </div>
      <div className="piece__meta">
        <p className="piece__no">N° {pad2(number)}</p>
        <h3 className="piece__name">
          <Link
            className="piece__open"
            to="/products/$id"
            params={{ id: product.id }}
          >
            {product.name}
          </Link>
        </h3>
        <p className="piece__sub">
          {product.workshopName}
          {product.productType ? ` · ${product.productType}` : ''}
        </p>
        <p className="piece__price">
          <span>Giá niêm yết</span> {formatPrice(product.price)}
        </p>
      </div>
    </article>
  )
}
