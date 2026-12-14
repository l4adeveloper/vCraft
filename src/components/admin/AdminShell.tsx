import { Link } from '@tanstack/react-router'
import { useId, useRef, useState } from 'react'
import { ADMIN_TABS } from '#/lib/admin-stats'
import { cx } from '#/lib/format'
import type { AdminTab } from '#/lib/admin-stats'
import type { ReactNode } from 'react'

const ICONS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M6 18L18 6',
  overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  quotes: 'M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 16h6',
  artisans:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
  notices:
    'M4 10v4h3l6 4V6L7 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11',
  accounts: 'M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6zM9 12l2 2 4-4',
  moderation: 'M4 4h16v12H8l-4 4zM9 9h6M9 12h4',
  performance: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  settings:
    'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  products: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  batches: 'M4 7h16M4 12h16M4 17h10M18 15v6M15 18h6',
  profile: 'M3 21V9l9-6 9 6v12h-6v-7H9v7z',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM20 20l-4.8-4.8',
} as const

export type DashIconName = keyof typeof ICONS

export function DashIcon({
  name,
  size = 20,
}: {
  name: DashIconName
  size?: number
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

/** Nhãn số việc chờ xử lý cạnh một mục điều hướng. */
export function NavBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="dash-nav__badge" aria-label={`${count} mục cần xử lý`}>
      {count}
    </span>
  )
}

interface DashShellProps {
  mobileNavigation?: boolean
  /** Chữ nhỏ cạnh thương hiệu, ví dụ "Quản trị" hoặc "Xưởng". */
  area?: string
  nav: ReactNode
  /** Phần bên trái thanh trên (ô tìm kiếm). */
  top?: ReactNode
  /** Phần bên phải thanh trên, trước tên người dùng (chuông thông báo). */
  tools?: ReactNode
  user: { name: string; role: string }
  ariaLabel: string
  children: ReactNode
}

/** Khung dashboard dùng chung: thanh bên điều hướng và thanh trên. */
export function DashShell({
  mobileNavigation = false,
  area,
  nav,
  top,
  tools,
  user,
  ariaLabel,
  children,
}: DashShellProps) {
  const [navOpen, setNavOpen] = useState(false)
  const navId = useId()
  const navToggle = useRef<HTMLButtonElement>(null)

  return (
    <div className={cx('dash', mobileNavigation && 'dash--mobile-navigation')}>
      <aside
        className="dash-side"
        aria-label={ariaLabel}
        onKeyDown={(event) => {
          if (mobileNavigation && navOpen && event.key === 'Escape') {
            event.preventDefault()
            setNavOpen(false)
            navToggle.current?.focus()
          }
        }}
      >
        <div className="dash-brand">
          <Link className="dash-brand__link" to="/home">
            <span className="dash-brand__mark" aria-hidden="true">
              v
            </span>
            vCraft
          </Link>
          {area && <small>{area}</small>}
        </div>
        {mobileNavigation && (
          <button
            ref={navToggle}
            type="button"
            className="dash-menu-toggle"
            aria-expanded={navOpen}
            aria-controls={navId}
            onClick={() => setNavOpen((open) => !open)}
          >
            <span>{navOpen ? 'Đóng' : 'Menu'}</span>
            <DashIcon name={navOpen ? 'close' : 'menu'} />
          </button>
        )}
        <nav
          id={mobileNavigation ? navId : undefined}
          className={cx('dash-nav', navOpen && 'is-open')}
          onClick={(event) => {
            if (
              mobileNavigation &&
              event.target instanceof Element &&
              event.target.closest('a')
            ) {
              setNavOpen(false)
            }
          }}
        >
          {nav}
        </nav>
      </aside>

      <div className="dash-main">
        <header className="dash-top">
          {top ?? <span />}
          <div className="dash-top__tools">
            {tools}
            <div className="dash-user">
              <span className="dash-avatar" aria-hidden="true">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="dash-user__text">
                <strong>{user.name}</strong>
                <small>{user.role}</small>
              </span>
            </div>
          </div>
        </header>
        <div className="dash-content">{children}</div>
      </div>
    </div>
  )
}

interface AdminShellProps {
  tab: AdminTab
  admin: { email: string; displayName: string | null }
  badges: Partial<Record<AdminTab, number>>
  query: string
  tools?: ReactNode
  children: ReactNode
}

/** Khung trang quản trị: điều hướng các tab và ô tìm yêu cầu báo giá. */
export function AdminShell({
  tab,
  admin,
  badges,
  query,
  tools,
  children,
}: AdminShellProps) {
  const name = admin.displayName?.trim() || admin.email.split('@')[0]
  return (
    <DashShell
      area="Quản trị"
      ariaLabel="Điều hướng quản trị"
      user={{ name, role: 'Ban quản lý làng nghề' }}
      tools={tools}
      nav={(Object.keys(ADMIN_TABS) as Array<AdminTab>).map((section) => (
        <Link
          key={section}
          to="/admin"
          search={{ tab: section === 'overview' ? undefined : section }}
          className={cx('dash-nav__link', section === tab && 'is-active')}
          aria-current={section === tab ? 'page' : undefined}
          preload={false}
        >
          <DashIcon name={section} />
          <span>{ADMIN_TABS[section]}</span>
          <NavBadge count={badges[section] ?? 0} />
        </Link>
      ))}
      top={
        <form
          className="dash-search"
          role="search"
          action="/admin"
          method="get"
        >
          <input type="hidden" name="tab" value="quotes" />
          <label className="sr-only" htmlFor="dash-search">
            Tìm yêu cầu báo giá
          </label>
          <DashIcon name="search" size={18} />
          <input
            id="dash-search"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Tìm yêu cầu: tên khách, email, mã YC-…"
            autoComplete="off"
          />
        </form>
      }
    >
      {children}
    </DashShell>
  )
}
