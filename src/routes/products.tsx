import { thumbUrl } from '#/lib/images'
import {
  Link,
  createFileRoute,
  notFound,
  redirect,
} from '@tanstack/react-router'
import { readProductCatalogSearch } from '#/lib/catalog'
import { cx, formatPrice } from '#/lib/format'
import { stockQuantityLabel } from '#/lib/retail'
import { useCatalog } from '#/lib/use-catalog'
import { listPublishedProducts } from '#/server/artisan'
import './artisan-catalog.css'

export const Route = createFileRoute('/products')({
  validateSearch: readProductCatalogSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const catalog = await listPublishedProducts({ data: deps })
    if (!catalog) throw notFound()
    if (deps.page && deps.page > catalog.pages) {
      throw redirect({
        to: '/products',
        search: { ...deps, page: catalog.page > 1 ? catalog.page : undefined },
        replace: true,
      })
    }
    return catalog
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData?.workshopName
          ? `Sản phẩm của ${loaderData.workshopName} — vCraft`
          : 'Sản phẩm làng nghề — vCraft',
      },
    ],
  }),
  component: ArtisanCatalog,
})

function ArtisanCatalog() {
  const { products, workshopName, productTypes, page, pages } =
    Route.useLoaderData()
  const { workshop, type } = Route.useSearch()
  const catalog = useCatalog()
  const present = new Set(productTypes)
  const types = [
    ...catalog.productTypes.filter((item) => present.has(item)),
    ...productTypes.filter((item) => !catalog.productTypes.includes(item)),
  ]

  return (
    <div className="artisan-catalog shell">
      <header className="artisan-catalog__heading">
        {workshopName ? (
          <Link to="/products" search={{}}>
            Tất cả sản phẩm
          </Link>
        ) : (
          <Link to="/home" hash="exhibition">
            Triển lãm
          </Link>
        )}
        <h1>
          {workshopName ? `Sản phẩm của ${workshopName}` : 'Sản phẩm làng nghề'}
        </h1>
        {workshopName && workshop && (
          <p>
            <Link to="/workshops/$id" params={{ id: workshop }}>
              Đọc câu chuyện và xem xưởng của {workshopName}
            </Link>
          </p>
        )}
      </header>
      {types.length > 0 && (
        <nav className="artisan-catalog__filters" aria-label="Phân loại">
          <Link
            to="/products"
            search={{ workshop }}
            preload={false}
            className={cx(!type && 'is-active')}
            aria-current={type ? undefined : 'page'}
          >
            Tất cả
          </Link>
          {types.map((item) => (
            <Link
              key={item}
              to="/products"
              search={{ workshop, type: item }}
              preload={false}
              className={cx(type === item && 'is-active')}
              aria-current={type === item ? 'page' : undefined}
            >
              {item}
            </Link>
          ))}
        </nav>
      )}
      {products.length ? (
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
                  <h2>{product.name}</h2>
                  <p>
                    {product.workshopName}
                    {product.productType ? ` · ${product.productType}` : ''}
                  </p>
                  <strong>{formatPrice(product.price)}</strong>
                  <p>
                    {product.stockStatus === 'made-to-order'
                      ? 'Nhận làm theo đơn'
                      : `Sẵn có: ${stockQuantityLabel(product)}`}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="notice">
          {type
            ? `Chưa có sản phẩm thuộc nhóm ${type.toLowerCase()}`
            : workshopName
              ? 'Xưởng này chưa đăng sản phẩm'
              : 'Chưa có sản phẩm nào được đăng'}
        </p>
      )}
      {pages > 1 && (
        <nav
          className="artisan-catalog__pages"
          aria-label="Phân trang sản phẩm"
        >
          {page > 1 && (
            <Link
              to="/products"
              search={{ workshop, type, page: page > 2 ? page - 1 : undefined }}
              preload={false}
              rel="prev"
              className="btn btn--ghost artisan-catalog__prev"
            >
              Trang trước
            </Link>
          )}
          <span role="status" aria-atomic="true">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link
              to="/products"
              search={{ workshop, type, page: page + 1 }}
              preload={false}
              rel="next"
              className="btn btn--ghost artisan-catalog__next"
            >
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </div>
  )
}
