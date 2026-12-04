import { createServerFn } from '@tanstack/react-start'
import { getHomeShowcase } from './artisan-store'

/** Trang chủ hiển thị sản phẩm, xưởng và lô thật từ các hộ đã được duyệt. */
export const readHomeShowcase = createServerFn().handler(() =>
  getHomeShowcase(),
)
