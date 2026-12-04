import { createServerFn } from '@tanstack/react-start'
import { getCatalog } from './catalog'

/** Server function riêng để trang không kéo mã CSDL của catalog.ts vào trình duyệt. */
export const readCatalog = createServerFn().handler(() => getCatalog())
