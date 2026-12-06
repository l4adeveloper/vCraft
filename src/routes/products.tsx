import { thumbUrl } from '#/lib/images'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { cx, formatPrice } from '#/lib/format'
import { stockQuantityLabel } from '#/lib/retail'
import { useCatalog } from '#/lib/use-catalog'
import { listPublishedProducts } from '#/server/artisan'
import './artisan-catalog.css'

type CatalogSearch = { workshop?: string; type?: string }

export const Route = createFileRoute('/products')({
  validateSearch: ({ workshop, type }: Record<string, unknown>) => {
    const search: CatalogSearch = {}
    if (workshop !== undefined)
      search.workshop = typeof workshop === 'string' ? workshop : ''
    if (typeof type === 'string' && type.trim() && type.length <= 40)
      search.type = type.trim()
    return search
  },
  loaderDeps: ({ search }) => ({ workshop: search.workshop }),
  loader: async ({ deps }) => {
    const catalog = await listPublishedProducts({ data: deps.workshop })
    if (!catalog) throw notFound()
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
  const { products, workshopName } = Route.useLoaderData()
  const { workshop, type } = Route.useSearch()
  const catalog = useCatalog()
  const present = new Set(
    products.flatMap((product) =>
      product.productType ? [product.productType] : [],
    ),
  )
  const types = [
    ...catalog.productTypes.filter((item) => present.has(item)),
    ...[...present].filter((item) => !catalog.productTypes.includes(item)),
  ]
  const visible = type
    ? products.filter((product) => product.productType === type)
    : products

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
      </header>
      {types.length > 0 && (
        <nav className="artisan-catalog__filters" aria-label="Phân loại">
          <Link
            to="/products"
            search={{ workshop }}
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
              className={cx(type === item && 'is-active')}
              aria-current={type === item ? 'page' : undefined}
            >
              {item}
            </Link>
          ))}
        </nav>
      )}
      {visible.length ? (
        <ul className="artisan-catalog__grid">
          {visible.map((product) => (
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
    </div>
  )
}
