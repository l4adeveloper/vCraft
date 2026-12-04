import { useEffect } from 'react'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  useLocation,
  useNavigate,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { SiteFooter } from '#/components/layout/SiteFooter'
import { SiteHeader } from '#/components/layout/SiteHeader'
import { OverlayHost } from '#/components/overlays/OverlayHost'
import { MOTION_BOOT_SCRIPT, useReducedMotion } from '#/lib/motionPref'
import { ExploreProvider } from '#/state/explore'
import { SessionRoleProvider } from '#/state/session'
import { readCatalog } from '#/server/catalog-fn'
import './admin.css'
import stylesheet from '../styles.css?url'

/** Không có JavaScript thì nội dung chờ hiệu ứng cuộn vẫn phải đọc được. */
const NO_SCRIPT_CSS =
  '[data-reveal]{opacity:1!important;transform:none!important;clip-path:none!important}'

const legacyHomeSections = new Map([
  ['cau-chuyen', 'story'],
  ['trien-lam', 'exhibition'],
  ['nghe-nhan', 'artisans'],
  ['ban-do', 'map'],
  ['dat-hang', 'custom-orders'],
])

const legacyWorkshopSections = new Map([
  ['ho-so', 'profile'],
  ['san-pham', 'products'],
  ['bao-gia', 'quotes'],
])

export const Route = createRootRoute({
  // Danh mục loại sản phẩm và ngân sách do Ban quản lý chỉnh, dùng ở nhiều form.
  loader: () => readCatalog(),
  staleTime: 60_000,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'vCraft — Triển lãm số làng gốm Bát Tràng' },
      {
        name: 'description',
        content:
          'Từ đất làng, thành câu chuyện. Khám phá tác phẩm gốm, người làm nghề, hành trình của từng mẻ gốm và bản đồ xưởng ở Bát Tràng',
      },
      { name: 'theme-color', content: '#F4EFE6' },
    ],
    links: [{ rel: 'stylesheet', href: stylesheet }],
  }),
  component: RootComponent,
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: MOTION_BOOT_SCRIPT }} />
        <noscript>
          <style>{NO_SCRIPT_CSS}</style>
        </noscript>
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function RootComponent() {
  const reduced = useReducedMotion()
  const navigate = useNavigate()
  const section = useLocation({
    select: ({ pathname, hash }) => {
      if (/^\/home\/?$/.test(pathname)) return legacyHomeSections.get(hash)
      if (/^\/artisan\/?$/.test(pathname))
        return legacyWorkshopSections.get(hash)
    },
  })
  useEffect(() => {
    if (section) void navigate({ hash: section, search: true, replace: true })
  }, [navigate, section])

  const buyerAccountPage = useLocation({
    select: ({ pathname }) => /^\/account\/?$/.test(pathname),
  })
  const accountPage = useLocation({
    select: ({ pathname }) =>
      /^\/(account|admin|artisan|login|signup)\/?$/.test(pathname),
  })
  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <SessionRoleProvider>
        <ExploreProvider>
          <a className="skip-link" href="#main-content">
            Đến nội dung chính
          </a>
          {!accountPage && <SiteHeader />}
          <main id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
          {!accountPage && <SiteFooter />}
          {(!accountPage || buyerAccountPage) && <OverlayHost />}
        </ExploreProvider>
      </SessionRoleProvider>
      <TanStackDevtools
        config={{ position: 'bottom-right' }}
        plugins={[
          { name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel /> },
        ]}
      />
    </MotionConfig>
  )
}

function NotFound() {
  return (
    <div className="not-found shell">
      <p className="eyebrow">Lỗi 404</p>
      <h1>Không tìm thấy trang</h1>
      <p>Trang bạn tìm có thể đã được chuyển hoặc không còn tồn tại</p>
      <Link className="btn btn--primary" to="/home">
        Về trang chủ
      </Link>
    </div>
  )
}
