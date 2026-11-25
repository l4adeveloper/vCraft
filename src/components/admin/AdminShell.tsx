import { Link } from '@tanstack/react-router'
import { SignOutButton } from '#/components/account/SignOutButton'
import { ADMIN_TABS } from '#/lib/admin-stats'
import { cx } from '#/lib/format'
import type { AdminTab } from '#/lib/admin-stats'
import type { ReactNode } from 'react'

const ICONS: Record<AdminTab | 'home' | 'search', string> = {
  overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  quotes: 'M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 16h6',
  artisans:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
  notices:
    'M4 10v4h3l6 4V6L7 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11',
  home: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM20 20l-4.8-4.8',
}

export function DashIcon({
  name,
  size = 20,
}: {
  name: keyof typeof ICONS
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

interface AdminShellProps {
  tab: AdminTab
  admin: { email: string; displayName: string | null }
  badges: Partial<Record<AdminTab, number>>
  query: string
  children: ReactNode
}

/** Khung chung của trang quản trị: thanh bên điều hướng và thanh trên có ô tìm kiếm. */
export function AdminShell({
  tab,
  admin,
  badges,
  query,
  children,
}: AdminShellProps) {
  const name = admin.displayName?.trim() || admin.email.split('@')[0]
  return (
    <div className="dash">
      <aside className="dash-side" aria-label="Điều hướng quản trị">
        <Link className="dash-brand" to="/admin">
          <span className="dash-brand__mark" aria-hidden="true">
            v
          </span>
          vCraft
          <small>Quản trị</small>
        </Link>
        <nav className="dash-nav">
          {(Object.keys(ADMIN_TABS) as Array<AdminTab>).map((section) => {
            const count = badges[section] ?? 0
            return (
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
                {count > 0 && (
                  <span
                    className="dash-nav__badge"
                    aria-label={`${count} mục cần xử lý`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>
        <div className="dash-side__foot">
          <Link className="dash-nav__link" to="/home">
            <DashIcon name="home" />
            <span>Trang công khai</span>
          </Link>
        </div>
      </aside>

      <div className="dash-main">
        <header className="dash-top">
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
          <div className="dash-user">
            <span className="dash-avatar" aria-hidden="true">
              {name.slice(0, 1).toUpperCase()}
            </span>
            <span className="dash-user__text">
              <strong>{name}</strong>
              <small>Ban quản lý làng nghề</small>
            </span>
            <SignOutButton />
          </div>
        </header>
        <div className="dash-content">{children}</div>
      </div>
    </div>
  )
}
