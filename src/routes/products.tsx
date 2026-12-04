import { thumbUrl } from '#/lib/images'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { formatPrice } from '#/lib/format'
import { listPublishedProducts } from '#/server/artisan'
import './artisan-catalog.css'

export const Route = createFileRoute('/products')({
  validateSearch: ({
    workshop,
  }: Record<string, unknown>): { workshop?: string } => {
    if (workshop === undefined) return {}
    return { workshop: typeof workshop === 'string' ? workshop : '' }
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
                  <p>{product.workshopName}</p>
                  <strong>{formatPrice(product.price)}</strong>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="notice">
          {workshopName
            ? 'Xưởng này chưa đăng sản phẩm'
            : 'Chưa có sản phẩm nào được đăng'}
        </p>
      )}
    </div>
  )
}
