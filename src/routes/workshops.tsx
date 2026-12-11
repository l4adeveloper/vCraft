import { Link, createFileRoute } from '@tanstack/react-router'
import { UploadedPhoto } from '#/components/ui/UploadedPhoto'
import { cx, formatNumber } from '#/lib/format'
import { useCatalog } from '#/lib/use-catalog'
import { formatWorkshopHours } from '#/lib/workshop-hours'
import { listPublicWorkshops } from '#/server/artisan'
import './artisan-catalog.css'
import './workshops.css'

type WorkshopSearch = { type?: string }

/** Danh bạ các hộ làm nghề: mỗi hộ một thẻ dẫn tới trang riêng. */
export const Route = createFileRoute('/workshops')({
  validateSearch: ({ type }: Record<string, unknown>): WorkshopSearch =>
    typeof type === 'string' && type.trim() && type.length <= 40
      ? { type: type.trim() }
      : {},
  loaderDeps: ({ search }) => ({ type: search.type }),
  loader: ({ deps }) => listPublicWorkshops({ data: deps.type }),
  head: () => ({
    meta: [
      { title: 'Các hộ làm nghề — vCraft' },
      {
        name: 'description',
        content:
          'Danh bạ các hộ làm gốm Bát Tràng đã được Ban quản lý xác minh: câu chuyện nghề, xưởng, sản phẩm và giờ đón khách.',
      },
    ],
  }),
  component: WorkshopDirectory,
})

function WorkshopDirectory() {
  const workshops = Route.useLoaderData()
  const { type } = Route.useSearch()
  const catalog = useCatalog()

  return (
    <div className="artisan-catalog workshops shell">
      <header className="artisan-catalog__heading">
        <Link to="/home" hash="artisans">
          Trang chủ
        </Link>
        <h1>Các hộ làm nghề</h1>
        <p className="workshops__intro">
          Mỗi hộ đã được Ban quản lý làng nghề xác minh. Mở trang của hộ để đọc
          câu chuyện làm nghề, xem xưởng, sản phẩm và nhật ký từng lô
        </p>
      </header>

      <nav
        className="artisan-catalog__filters"
        aria-label="Lọc theo loại sản phẩm"
      >
        <Link
          to="/workshops"
          search={{}}
          className={cx(!type && 'is-active')}
          aria-current={type ? undefined : 'page'}
        >
          Tất cả
        </Link>
        {catalog.productTypes.map((item) => (
          <Link
            key={item}
            to="/workshops"
            search={{ type: item }}
            className={cx(type === item && 'is-active')}
            aria-current={type === item ? 'page' : undefined}
          >
            {item}
          </Link>
        ))}
      </nav>

      <p className="workshops__count" role="status">
        {type
          ? `${formatNumber(workshops.length)} hộ làm ${type.toLowerCase()}`
          : `${formatNumber(workshops.length)} hộ`}
      </p>

      {workshops.length ? (
        <ul className="workshops__grid">
          {workshops.map((workshop) => {
            const hours = workshop.openingHours?.appointmentOnly
              ? 'Đón khách theo hẹn'
              : formatWorkshopHours(workshop.openingHours)
            return (
              <li key={workshop.id}>
                <Link
                  to="/workshops/$id"
                  params={{ id: workshop.id }}
                  className="workshop-card"
                >
                  <div className="workshop-card__photo">
                    {workshop.coverUrl ? (
                      <UploadedPhoto
                        url={workshop.coverUrl}
                        alt=""
                        sizes="(min-width: 64rem) 33vw, (min-width: 40rem) 50vw, 100vw"
                      />
                    ) : (
                      <span
                        className="workshop-card__placeholder"
                        aria-hidden="true"
                      >
                        {workshop.name.slice(0, 1)}
                      </span>
                    )}
                    {workshop.experience && (
                      <span className="workshop-card__tag">Có trải nghiệm</span>
                    )}
                  </div>
                  <div className="workshop-card__body">
                    <h2>{workshop.name}</h2>
                    {workshop.artisanName && <p>{workshop.artisanName}</p>}
                    {workshop.productTypes.length > 0 && (
                      <p className="workshop-card__types">
                        {workshop.productTypes.join(' · ')}
                      </p>
                    )}
                    <p className="workshop-card__meta">
                      {formatNumber(workshop.productCount)} sản phẩm ·{' '}
                      {formatNumber(workshop.batchCount)} lô
                      {hours ? ` · ${hours}` : ''}
                    </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="notice">
          {type
            ? `Chưa có hộ nào nhận làm ${type.toLowerCase()}`
            : 'Chưa có hộ nào được duyệt'}
        </p>
      )}
    </div>
  )
}
