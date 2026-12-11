import { callApi } from '#/lib/api'
import { useEffect, useId, useRef, useState } from 'react'
import { DashIcon } from '#/components/admin/AdminShell'
import { cx, formatDateTime } from '#/lib/format'

interface Item {
  id: string
  title: string
  body: string
  link: string | null
  createdAt: string
  read: boolean
}

/** Chuông thông báo: tải khi trang mở, đánh dấu đã đọc khi người dùng mở danh sách. */
export function NotificationBell({ className }: { className?: string }) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const [items, setItems] = useState<Array<Item>>([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = () =>
      callApi<{ items: Array<Item>; unread: number }>('/api/notifications')
        .then((response) => {
          if (cancelled || !response.ok) return
          const data = response.data
          setItems(data.items)
          setUnread(data.unread)
          setFailed(false)
        })
        .catch(() => {
          if (!cancelled) setFailed(true)
        })
    void load()
    // Kiểm tra thông báo mới mỗi phút khi trang đang mở.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !root.current?.contains(event.target as Node)
      )
        setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  function toggle() {
    const next = !open
    setOpen(next)
    if (next && unread > 0) {
      setUnread(0)
      void callApi('/api/notifications', { method: 'POST' }).catch(() => {})
    }
  }

  return (
    <div className={cx('bell', className)} ref={root}>
      <button
        type="button"
        className="bell__button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
        onClick={toggle}
      >
        <DashIcon name="bell" />
        {unread > 0 && (
          <span className="bell__count">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>
      {open && (
        <div
          className="bell__panel"
          id={id}
          role="region"
          aria-label="Thông báo"
        >
          <p className="bell__title">Thông báo</p>
          {failed ? (
            <p className="bell__empty">Chưa tải được thông báo</p>
          ) : items.length ? (
            <ul className="bell__list">
              {items.map((item) => {
                const content = (
                  <>
                    <strong>{item.title}</strong>
                    {item.body && <span>{item.body}</span>}
                    <time dateTime={item.createdAt}>
                      {formatDateTime(item.createdAt)}
                    </time>
                  </>
                )
                return (
                  <li key={item.id} className={cx(!item.read && 'is-unread')}>
                    {item.link ? (
                      <a href={item.link}>{content}</a>
                    ) : (
                      <div>{content}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="bell__empty">Chưa có thông báo nào</p>
          )}
        </div>
      )}
    </div>
  )
}
