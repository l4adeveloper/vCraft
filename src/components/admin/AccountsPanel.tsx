import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ACCOUNT_ROLES, ACCOUNT_STATES } from '#/lib/account-admin'
import { formatNumber } from '#/lib/format'
import type { AccountRole } from '#/lib/account'
import type { AccountList, AccountState, AuditEntry } from '#/lib/account-admin'
import { AccountRow } from './accounts/AccountRow'
import { CreateAdmin, IssuedPassword } from './accounts/AccountForms'
import { AuditLog } from './accounts/AuditLog'
import type { Issued } from './accounts/shared'

type Search = { q?: string; role?: AccountRole; state?: AccountState }

export function AccountsPanel({
  list,
  log,
  self,
  search,
}: {
  list: AccountList
  log: Array<AuditEntry>
  self: string
  search: Search
}) {
  const { accounts, total, page, pages, counts } = list
  const [issued, setIssued] = useState<Issued | null>(null)
  const [creating, setCreating] = useState(false)
  const filtered = Boolean(search.q || search.role || search.state)

  return (
    <div className="dash-panel">
      <header className="dash-head">
        <div>
          <h1>Tài khoản</h1>
          <p>
            {formatNumber(counts.admin)} quản trị ·{' '}
            {formatNumber(counts.artisan)} nghệ nhân ·{' '}
            {formatNumber(counts.customer)} khách hàng
            {counts.disabled > 0 &&
              ` · ${formatNumber(counts.disabled)} đã khóa`}
          </p>
        </div>
        <div className="dash-head__actions">
          <button
            type="button"
            className="dash-btn dash-btn--primary"
            aria-expanded={creating}
            onClick={() => setCreating((value) => !value)}
          >
            {creating ? 'Đóng' : 'Tạo tài khoản quản trị'}
          </button>
        </div>
      </header>

      {issued && (
        <IssuedPassword issued={issued} onDone={() => setIssued(null)} />
      )}
      {creating && (
        <CreateAdmin
          onCreated={(next) => {
            setIssued(next)
            setCreating(false)
          }}
        />
      )}

      <section className="dash-card" aria-labelledby="accounts-list-title">
        <h2 id="accounts-list-title" className="sr-only">
          Danh sách tài khoản
        </h2>
        <form className="accounts-filter" method="get" action="/admin">
          <input type="hidden" name="tab" value="accounts" />
          <label className="accounts-filter__search">
            <span className="sr-only">Tìm tài khoản</span>
            <input
              type="search"
              name="q"
              defaultValue={search.q ?? ''}
              placeholder="Tìm theo email, tên hoặc tên xưởng"
              autoComplete="off"
            />
          </label>
          <label>
            <span className="sr-only">Vai trò</span>
            <select name="role" defaultValue={search.role ?? ''}>
              <option value="">Mọi vai trò</option>
              {(Object.keys(ACCOUNT_ROLES) as Array<AccountRole>).map(
                (role) => (
                  <option key={role} value={role}>
                    {ACCOUNT_ROLES[role]}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            <span className="sr-only">Trạng thái</span>
            <select name="state" defaultValue={search.state ?? ''}>
              <option value="">Mọi trạng thái</option>
              {(Object.keys(ACCOUNT_STATES) as Array<AccountState>).map(
                (state) => (
                  <option key={state} value={state}>
                    {ACCOUNT_STATES[state]}
                  </option>
                ),
              )}
            </select>
          </label>
          <button type="submit" className="dash-btn dash-btn--ghost">
            Lọc
          </button>
          {filtered && (
            <Link
              to="/admin"
              search={{ tab: 'accounts' }}
              preload={false}
              className="accounts-filter__clear"
            >
              Bỏ lọc
            </Link>
          )}
        </form>
        <p className="accounts-count" role="status">
          {filtered
            ? `${formatNumber(total)} tài khoản khớp bộ lọc`
            : `${formatNumber(total)} tài khoản`}
        </p>

        {accounts.length ? (
          <ul className="accounts-list">
            {accounts.map((account) => (
              <AccountRow
                key={account.email}
                account={account}
                self={account.email === self}
                onIssued={setIssued}
              />
            ))}
          </ul>
        ) : (
          <p className="dash-empty">Không có tài khoản nào khớp bộ lọc</p>
        )}

        {pages > 1 && (
          <nav className="admin-pages" aria-label="Phân trang tài khoản">
            {page > 1 && (
              <Link
                to="/admin"
                search={{ tab: 'accounts', ...search, page: page - 1 }}
                preload={false}
              >
                Trang trước
              </Link>
            )}
            <span>
              Trang {page}/{pages}
            </span>
            {page < pages && (
              <Link
                to="/admin"
                search={{ tab: 'accounts', ...search, page: page + 1 }}
                preload={false}
              >
                Trang sau
              </Link>
            )}
          </nav>
        )}
      </section>

      <AuditLog log={log} />
    </div>
  )
}
