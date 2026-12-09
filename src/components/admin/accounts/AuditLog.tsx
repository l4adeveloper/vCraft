import { AUDIT_ACTIONS } from '#/lib/account-admin'
import { formatDateTime } from '#/lib/format'
import type { AuditEntry } from '#/lib/account-admin'

export function AuditLog({ log }: { log: Array<AuditEntry> }) {
  return (
    <section className="dash-card" aria-labelledby="audit-title">
      <header className="dash-card__head">
        <h2 id="audit-title">Nhật ký quản trị</h2>
        <p>40 thao tác gần nhất của Ban quản lý</p>
      </header>
      {log.length ? (
        <ol className="audit-log">
          {log.map((entry) => (
            <li key={entry.id}>
              <time dateTime={entry.createdAt}>
                {formatDateTime(entry.createdAt)}
              </time>
              <p>
                <strong>{AUDIT_ACTIONS[entry.action]}</strong>
                {entry.target && <> · {entry.target}</>}
                {entry.detail && (
                  <span className="audit-log__detail"> · {entry.detail}</span>
                )}
              </p>
              <span className="audit-log__actor">{entry.actor}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="dash-empty">Chưa có thao tác nào được ghi lại</p>
      )}
    </section>
  )
}
