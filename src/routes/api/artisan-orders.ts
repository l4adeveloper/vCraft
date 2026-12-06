import { createFileRoute } from '@tanstack/react-router'
import { QUOTATION_STATES } from '#/lib/quotation'
import { currentAccount } from '#/server/auth'
import { RETAIL_STATUSES } from '#/lib/retail'
import { getArtisanInvitations } from '#/server/quotes'
import { getArtisanRetailOrders } from '#/server/retail-orders'
import { getRevenueEntries } from '#/server/revenue'

/** Dấu BOM để Excel nhận đúng UTF-8. */
const BOM = String.fromCharCode(0xfeff)

const RESPONSES = {
  pending: 'Chưa phản hồi',
  offered: 'Đã chào giá',
  declined: 'Từ chối',
} as const

/** Ô CSV: bọc ngoặc kép, chặn công thức khi mở bằng Excel. */
function cell(value: string | number | null) {
  if (value === null) return ''
  const text = String(value)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

/** Danh sách yêu cầu và đơn của xưởng đang đăng nhập, dạng CSV mở được bằng Excel. */
export const Route = createFileRoute('/api/artisan-orders')({
  server: {
    handlers: {
      GET: async () => {
        const account = await currentAccount()
        if (account?.role !== 'artisan' || account.artisanStatus !== 'approved')
          return new Response('Cần đăng nhập bằng tài khoản xưởng đã duyệt', {
            status: 403,
          })
        const [rows, retail, revenue] = await Promise.all([
          getArtisanInvitations(account.email),
          getArtisanRetailOrders(account.email),
          getRevenueEntries(account.email),
        ])
        const sales = new Map(
          revenue.map((sale) => [`${sale.kind}:${sale.id}`, sale]),
        )
        const header = [
          'Loại đơn',
          'Mã',
          'Loại sản phẩm',
          'Sản phẩm hỏi mua',
          'Số lượng',
          'Hạn giao',
          'Đơn giá khách đề xuất',
          'Phản hồi của xưởng',
          'Đơn giá xưởng chào',
          'Ngày hoàn thành',
          'Khách chọn xưởng',
          'Trạng thái đơn',
          'Thành tiền',
          'Doanh thu đã giao',
          'Ngày giao thực tế',
          'Tiến độ (%)',
          'Yêu cầu riêng',
          'Bộ / phiên bản',
          'Mã giỏ hàng',
        ]
        const lines = rows.map((row) => {
          const sale = sales.get(`wholesale:${row.id}`)
          const percent = [...row.progress]
            .reverse()
            .find((entry) => entry.percent !== null)?.percent
          return [
            'Báo giá sỉ',
            row.code,
            row.productType,
            row.productName,
            row.quantity,
            row.deadline,
            row.targetUnitPrice,
            RESPONSES[row.response],
            row.unitPrice,
            row.completionDate,
            row.selected ? 'Có' : 'Không',
            QUOTATION_STATES[row.state],
            row.selected && row.unitPrice !== null
              ? row.unitPrice * row.quantity
              : null,
            sale?.value ?? 0,
            sale ? (sale.deliveredAt ?? 'Chưa có ngày giao') : null,
            percent ?? null,
            row.customization,
            null,
            null,
          ]
            .map(cell)
            .join(',')
        })
        const retailLines = retail.map((order) => {
          const sale = sales.get(`retail:${order.id}`)
          const percent = [...order.progress]
            .reverse()
            .find((entry) => entry.percent !== null)?.percent
          return [
            'Mua lẻ',
            order.code,
            null,
            order.productName,
            order.quantity,
            null,
            null,
            null,
            order.unitPrice,
            order.completionDate,
            null,
            RETAIL_STATUSES[order.status],
            order.unitPrice * order.quantity,
            sale?.value ?? 0,
            sale ? (sale.deliveredAt ?? 'Chưa có ngày giao') : null,
            percent ?? null,
            order.contact.note,
            order.variantName,
            order.checkoutId
              ? `GH-${order.checkoutId.slice(0, 8).toUpperCase()}`
              : null,
          ]
            .map(cell)
            .join(',')
        })
        const csv = `${BOM}${[header.map(cell).join(','), ...lines, ...retailLines].join('\r\n')}\r\n`
        return new Response(csv, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="vcraft-don-hang-${new Date().toISOString().slice(0, 10)}.csv"`,
            'Cache-Control': 'private, no-store',
          },
        })
      },
    },
  },
})
