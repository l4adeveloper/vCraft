import { useCallback, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
} from 'motion/react'
import { SignOutButton } from '#/components/account/SignOutButton'
import { ShoppingBag } from '#/components/ui/Icon'
import { useCart } from '#/state/cart'
import { accountPage } from '#/lib/account'
import { cx } from '#/lib/format'
import { useDialogBehavior } from '#/lib/hooks'
import { DUR, EASE_IN_OUT, EASE_OUT, STAGGER } from '#/lib/motion'
import { scrollToCurrentSection } from '#/lib/section-scroll'
import { useExplore } from '#/state/explore'
import { useSessionRole } from '#/state/session'

export const NAV_ITEMS = [
  { label: 'Triển lãm', hash: 'exhibition' },
  { label: 'Nghệ nhân', hash: 'artisans' },
  { label: 'Bản đồ làng', hash: 'map' },
]

const ACCOUNT_LABELS = {
  artisan: 'Xưởng của tôi',
  admin: 'Quản trị',
  customer: 'Tài khoản',
}

function menuItemMotion(index: number) {
  return {
    initial: { opacity: 0, y: 28 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0 },
    transition: {
      duration: DUR.section,
      ease: EASE_OUT,
      delay: 0.2 + index * STAGGER,
    },
  }
}

function MenuNumber({ index }: { index: number }) {
  return (
    <span className="menu__no" aria-hidden="true">
      {String(index + 1).padStart(2, '0')}
    </span>
  )
}

export function SiteHeader() {
  const { open } = useExplore()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const role = useSessionRole()
  const accountMenuIndex = NAV_ITEMS.length + (role === 'artisan' ? 1 : 0)
  const signOutMenuIndex = accountMenuIndex + (role === 'customer' ? 2 : 1)
  const cart = useCart()
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const header = useRef<HTMLElement>(null)
  const { scrollY } = useScroll()
  useMotionValueEvent(scrollY, 'change', (value) => setScrolled(value > 24))

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  useDialogBehavior(menuOpen, header, closeMenu, { autoFocus: false })

  const accountLink = role && (
    <Link to={accountPage(role)} preload={false} onClick={closeMenu}>
      {ACCOUNT_LABELS[role]}
    </Link>
  )
  const accountActions = role && (
    <>
      {role === 'artisan' && (
        <Link to="/community-news" onClick={closeMenu}>
          Tin cộng đồng
        </Link>
      )}
      {accountLink}
      <SignOutButton />
    </>
  )

  const requestQuote = () => {
    setMenuOpen(false)
    open({ type: 'quote' })
  }

  return (
    <header
      ref={header}
      className={cx(
        'site-header',
        scrolled && 'is-scrolled',
        menuOpen && 'is-menu-open',
      )}
    >
      <div className="site-header__bar shell">
        <Link
          className="wordmark"
          to="/home"
          onClick={closeMenu}
          aria-label="vCraft — Trang chủ"
        >
          vCraft
        </Link>
        <nav className="site-nav" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.hash}
              to="/home"
              hash={item.hash}
              onClick={scrollToCurrentSection}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {(role === null || role === 'customer') && (
          <Link
            to="/cart"
            className="site-cart"
            onClick={closeMenu}
            aria-label={`Giỏ hàng, ${cartCount} bộ hoặc sản phẩm`}
          >
            <ShoppingBag />
            <span className="site-cart__label">Giỏ hàng</span>
            <span className="site-cart__count">({cartCount})</span>
          </Link>
        )}
        {role === 'customer' && (
          <button
            type="button"
            className="btn btn--primary btn--small site-header__cta"
            onClick={requestQuote}
          >
            Đặt hàng theo yêu cầu
          </button>
        )}
        {role ? (
          <nav
            className={cx(
              'site-header__account site-header__signed-in-actions',
              role === 'artisan' && 'site-header__artisan-actions',
            )}
            aria-label="Tài khoản"
          >
            {accountActions}
          </nav>
        ) : (
          <nav className="site-header__account" aria-label="Tài khoản">
            <Link to="/login" preload={false} onClick={closeMenu}>
              Đăng nhập
            </Link>
            <Link to="/signup" preload={false} onClick={closeMenu}>
              Đăng ký
            </Link>
          </nav>
        )}
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <span>{menuOpen ? 'Đóng' : 'Menu'}</span>
          <span className="menu-toggle__bars" aria-hidden="true">
            <i />
            <i />
          </span>
        </button>
      </div>
      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            id="site-menu"
            className="menu"
            initial={{ clipPath: 'inset(0% 0% 100% 0%)' }}
            animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
            exit={{ clipPath: 'inset(0% 0% 100% 0%)' }}
            transition={{ duration: DUR.overlay, ease: EASE_IN_OUT }}
          >
            <nav
              className="menu__nav shell"
              aria-label="Điều hướng trên di động"
            >
              <ul>
                {NAV_ITEMS.map((item, index) => (
                  <motion.li key={item.hash} {...menuItemMotion(index)}>
                    <Link
                      to="/home"
                      hash={item.hash}
                      onClick={(event) => {
                        closeMenu()
                        scrollToCurrentSection(event)
                      }}
                    >
                      <MenuNumber index={index} />
                      <span>{item.label}</span>
                    </Link>
                  </motion.li>
                ))}
                {role === 'artisan' && (
                  <motion.li {...menuItemMotion(NAV_ITEMS.length)}>
                    <Link to="/community-news" onClick={closeMenu}>
                      <MenuNumber index={NAV_ITEMS.length} />
                      <span>Tin cộng đồng</span>
                    </Link>
                  </motion.li>
                )}
                {role && (
                  <motion.li {...menuItemMotion(accountMenuIndex)}>
                    <Link
                      to={accountPage(role)}
                      preload={false}
                      onClick={closeMenu}
                    >
                      <MenuNumber index={accountMenuIndex} />
                      <span>{ACCOUNT_LABELS[role]}</span>
                    </Link>
                  </motion.li>
                )}
                {role === 'customer' && (
                  <motion.li {...menuItemMotion(accountMenuIndex + 1)}>
                    <button
                      type="button"
                      className="menu__link"
                      onClick={requestQuote}
                    >
                      <MenuNumber index={accountMenuIndex + 1} />
                      <span>Đặt hàng theo yêu cầu</span>
                    </button>
                  </motion.li>
                )}
                {role && (
                  <motion.li {...menuItemMotion(signOutMenuIndex)}>
                    <SignOutButton
                      className="menu__link"
                      prefix={<MenuNumber index={signOutMenuIndex} />}
                    />
                  </motion.li>
                )}
              </ul>
              <motion.div
                className="menu__foot"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DUR.section, delay: 0.55 }}
              >
                <p>Triển lãm số làng gốm Bát Tràng</p>
              </motion.div>
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  )
}
