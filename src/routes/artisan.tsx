import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { QuoteReplies } from '#/components/artisan/QuoteReplies'
import { ArtisanQuotation } from '#/components/quotation/QuotationCards'
import {
  BatchForm,
  ProductForm,
  ProfileForm,
  ReplyForm,
} from '#/components/artisan/WorkspaceForms'
import { BatchQr } from '#/components/batch/BatchQr'
import { QUOTE_STATUSES } from '#/data/types'
import { accountPage } from '#/lib/account'
import { formatDate, formatNumber, formatPrice } from '#/lib/format'
import { getArtisanDashboard } from '#/server/artisan'
import type { ArtisanQuote } from '#/lib/artisan'
import './artisan.css'
import './batch.css'

export const Route = createFileRoute('/artisan')({
  loader: async () => {
    const dashboard = await getArtisanDashboard()
    if (dashboard.role !== 'artisan') {
      throw redirect({
        to: dashboard.role ? accountPage(dashboard.role) : '/login',
        replace: true,
      })
    }
    return dashboard
  },
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  head: () => ({
    meta: [
      { title: 'Xưởng của tôi — vCraft' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ArtisanWorkspace,
})

function ArtisanWorkspace() {
  const { account, profile, products, batches, quotes, invitations } =
    Route.useLoaderData()
  const batchById = new Map(batches.map((batch) => [batch.id, batch]))
  const activeInvitations = invitations.filter((quote) => !quote.hidden)
  const hiddenInvitations = invitations.filter((quote) => quote.hidden)
  return (
    <div className="artisan-workspace shell">
      <header className="admin-toolbar">
        <Link className="wordmark" to="/home">
          vCraft
        </Link>
        <div className="admin-toolbar__actions">
          <Link to="/products">Cửa hàng làng nghề</Link>
        </div>
      </header>
      <div className="artisan-banner">
        <h1>Xưởng của tôi</h1>
        <p>{profile?.name ?? account.displayName ?? account.email}</p>
      </div>
      {account.artisanStatus !== 'approved' ? (
        <section className="artisan-panel" aria-labelledby="approval-heading">
          <h2 id="approval-heading">
            {account.artisanStatus === 'rejected'
              ? 'Tài khoản chưa được chấp thuận'
              : 'Đang chờ duyệt tài khoản'}
          </h2>
          <p>
            {account.artisanStatus === 'rejected'
              ? 'Liên hệ Hội làng nghề nếu bạn cần xác minh lại thông tin hộ gia đình'
              : 'Hội làng nghề sẽ xác minh thông tin hộ gia đình trước khi bạn có thể quản lý xưởng và đăng sản phẩm'}
          </p>
        </section>
      ) : (
        <div className="artisan-layout">
          <nav className="artisan-nav" aria-label="Quản lý xưởng">
            <a href="#profile">Hồ sơ xưởng</a>
            <a href="#batches">
              Lô sản xuất <span>{formatNumber(batches.length)}</span>
            </a>
            <a href="#products">
              Sản phẩm <span>{formatNumber(products.length)}</span>
            </a>
            <a href="#quotes">
              Yêu cầu báo giá{' '}
              <span>
                {formatNumber(quotes.length + activeInvitations.length)}
              </span>
            </a>
          </nav>
          <div className="artisan-sections">
            <section
              className="artisan-panel"
              id="profile"
              aria-labelledby="profile-title"
            >
              <header>
                <h2 id="profile-title">Hồ sơ xưởng</h2>
                <p>Thông tin xưởng sẽ hiển thị cùng sản phẩm đã đăng</p>
              </header>
              <ProfileForm profile={profile} />
            </section>
            <section
              className="artisan-panel"
              id="batches"
              aria-labelledby="batches-title"
            >
              <header>
                <h2 id="batches-title">Lô sản xuất</h2>
                <p>
                  Ghi nhật ký từng lô kèm ảnh minh chứng. Mỗi lô có một mã QR
                  dán lên sản phẩm; khách quét để xem toàn bộ quá trình làm ra
                  lô đó
                </p>
              </header>
              {batches.length > 0 && (
                <div className="admin-quotes">
                  {batches.map((batch) => (
                    <details className="admin-quote" key={batch.id}>
                      <summary>
                        <span>
                          <strong>{batch.name}</strong>
                          <span>
                            {batch.code} · {formatNumber(batch.journal.length)}{' '}
                            mốc · {formatNumber(batch.productCount)} sản phẩm
                          </span>
                        </span>
                      </summary>
                      <div className="admin-quote__body batch-editor">
                        <BatchQr
                          code={batch.code}
                          url={batch.url}
                          qrSvg={batch.qrSvg}
                          name={batch.name}
                          tools
                        />
                        <BatchForm batch={batch} />
                      </div>
                    </details>
                  ))}
                </div>
              )}
              {profile ? (
                <details className="admin-quote" open={batches.length === 0}>
                  <summary>
                    <span>
                      <strong>Tạo lô sản xuất mới</strong>
                    </span>
                  </summary>
                  <div className="admin-quote__body">
                    <BatchForm />
                  </div>
                </details>
              ) : (
                <p className="notice">Lưu hồ sơ xưởng để tạo lô sản xuất</p>
              )}
            </section>
            <section
              className="artisan-panel"
              id="products"
              aria-labelledby="products-title"
            >
              <header>
                <h2 id="products-title">Sản phẩm</h2>
              </header>
              {products.length > 0 && (
                <div className="admin-quotes">
                  {products.map((product) => (
                    <details className="admin-quote" key={product.id}>
                      <summary>
                        <span>
                          <strong>{product.name}</strong>
                          <span>
                            {formatPrice(product.price)}
                            {batchById.has(product.batchId) &&
                              ` · Lô ${batchById.get(product.batchId)?.code}`}
                          </span>
                        </span>
                        <span className="admin-status admin-status--completed">
                          Đã đăng
                        </span>
                      </summary>
                      <div className="admin-quote__body">
                        <p>
                          <Link to="/products/$id" params={{ id: product.id }}>
                            Xem trang sản phẩm
                          </Link>
                        </p>
                        <ProductForm product={product} batches={batches} />
                      </div>
                    </details>
                  ))}
                </div>
              )}
              {!profile ? (
                <p className="notice">Lưu hồ sơ xưởng để đăng sản phẩm</p>
              ) : batches.length === 0 ? (
                <p className="notice">
                  Tạo một <a href="#batches">lô sản xuất</a> trước khi đăng sản
                  phẩm. Sản phẩm dùng nhật ký và mã QR của lô
                </p>
              ) : (
                <details className="admin-quote" open={products.length === 0}>
                  <summary>
                    <span>
                      <strong>Đăng sản phẩm mới</strong>
                    </span>
                  </summary>
                  <div className="admin-quote__body">
                    <ProductForm batches={batches} />
                  </div>
                </details>
              )}
            </section>
            <section
              className="artisan-panel"
              id="quotes"
              aria-labelledby="quotes-title"
            >
              <header>
                <h2 id="quotes-title">Yêu cầu báo giá</h2>
                <p>Xem yêu cầu từ khách và gửi chào giá kèm ngày hoàn thành</p>
              </header>
              {quotes.length || activeInvitations.length ? (
                <div className="admin-quotes">
                  {activeInvitations.map((quote) => (
                    <ArtisanQuotation key={quote.id} quote={quote} />
                  ))}
                  {quotes.map((quote) => (
                    <AssignedQuote key={quote.id} quote={quote} />
                  ))}
                </div>
              ) : (
                <p className="notice">Chưa có yêu cầu báo giá mới</p>
              )}
              {hiddenInvitations.length > 0 && (
                <details className="admin-quote">
                  <summary>
                    <span>
                      <strong>
                        Yêu cầu đã ẩn ({hiddenInvitations.length})
                      </strong>
                    </span>
                  </summary>
                  <div className="admin-quote__body admin-quotes">
                    {hiddenInvitations.map((quote) => (
                      <ArtisanQuotation key={quote.id} quote={quote} />
                    ))}
                  </div>
                </details>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

function AssignedQuote({ quote }: { quote: ArtisanQuote }) {
  return (
    <details className="admin-quote">
      <summary>
        <span>
          <strong>{quote.productName ?? quote.productType}</strong>
          <span>
            {formatNumber(quote.allocatedQuantity)} sản phẩm được phân bổ · Hạn
            giao {formatDate(quote.deadline)}
          </span>
        </span>
        <span className={`admin-status admin-status--${quote.status}`}>
          {quote.status === 'completed'
            ? QUOTE_STATUSES.completed
            : quote.reply
              ? 'Đã phản hồi'
              : 'Chờ phản hồi'}
        </span>
      </summary>
      <div className="admin-quote__body">
        <dl className="admin-facts">
          <div>
            <dt>Mã yêu cầu</dt>
            <dd>{quote.code}</dd>
          </div>
          <div>
            <dt>Tổng số lượng khách cần</dt>
            <dd>{formatNumber(quote.quantity)}</dd>
          </div>
          <div>
            <dt>Ngân sách dự kiến</dt>
            <dd>{quote.budget}</dd>
          </div>
          {quote.customization && (
            <div className="admin-facts__wide">
              <dt>Yêu cầu riêng</dt>
              <dd>{quote.customization}</dd>
            </div>
          )}
        </dl>
        {quote.reply && <QuoteReplies replies={[quote.reply]} />}
        {quote.status !== 'completed' && <ReplyForm quote={quote} />}
      </div>
    </details>
  )
}
