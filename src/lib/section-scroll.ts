import type { MouseEvent } from 'react'

export function scrollToCurrentSection(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  )
    return

  const { hash, href } = event.currentTarget
  if (!hash || href !== window.location.href) return
  const section = document.getElementById(hash.slice(1))
  if (!section) return

  // A repeat click should scroll without restoring the current history entry.
  event.preventDefault()
  window.requestAnimationFrame(() => {
    if (window.location.href === href)
      section.scrollIntoView({ block: 'start' })
  })
}
