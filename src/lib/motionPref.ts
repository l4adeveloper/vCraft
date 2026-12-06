import { useSyncExternalStore } from 'react'

/**
 * Công tắc chuyển động của cả trang là class `motion` trên <html>, do đoạn
 * script trong <head> gắn trước khi vẽ (xem `routes/__root.tsx`):
 *   - mặc định bật chuyển động, tương đương `?motion=on`;
 *   - thêm `?motion=off` vào URL → tắt chuyển động;
 *   - không có JavaScript → không có class, trang đứng yên và đọc được.
 * CSS dùng `html.motion …` / `html:not(.motion) …`; component dùng hook này.
 */
export const MOTION_BOOT_SCRIPT =
  "(function(){try{document.documentElement.classList.toggle('motion',new URLSearchParams(location.search).get('motion')!=='off')}catch(e){}})()"

const noop = () => () => {}

/** `true` khi nên bỏ chuyển động. Khi render phía máy chủ luôn là `false`. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    noop,
    () => !document.documentElement.classList.contains('motion'),
    () => false,
  )
}
