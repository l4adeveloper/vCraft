import { STAT_RANGES } from '#/lib/admin-stats'
import { formatDate } from '#/lib/format'
import type { AdminStats } from '#/lib/admin-stats'

/** Xuất số liệu trang Tổng quan quản trị thành file CSV. */
function csvCell(value: string | number) {
  const text = String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function downloadReport(stats: AdminStats) {
  const range = STAT_RANGES[stats.range]
  const rows: Array<Array<string | number>> = [
    [
      'Báo cáo quản trị vCraft',
      `${range.label} đến ${formatDate(stats.today)}`,
    ],
    [],
    ['Chỉ số', 'Kỳ này', range.previous],
    [
      'Doanh thu đơn đã giao (đồng)',
      stats.revenue.value,
      stats.revenue.previousValue,
    ],
    ['Tổng doanh thu toàn thời gian (đồng)', stats.revenue.allTimeValue, ''],
    [
      'Doanh thu đơn cũ chưa có ngày giao (đồng)',
      stats.revenue.undatedValue,
      '',
    ],
    ['Yêu cầu báo giá', stats.quotes.current, stats.quotes.previous],
    ['Đơn đã chốt', stats.deals.current, stats.deals.previous],
    [
      'Giá trị đơn đã chốt (đồng)',
      stats.deals.value,
      stats.deals.previousValue,
    ],
    ['Sản phẩm được hỏi', stats.quotes.quantity, ''],
    [],
    ['Tháng', 'Yêu cầu', 'Số lượng', 'Đơn sỉ chốt', 'Doanh thu đã giao (đồng)'],
    ...stats.monthly.map((m) => [
      m.month,
      m.quotes,
      m.quantity,
      m.deals,
      m.value,
    ]),
    [],
    ['Loại sản phẩm', 'Yêu cầu', 'Số lượng'],
    ...stats.productTypes.map((r) => [r.productType, r.quotes, r.quantity]),
    [],
    [
      'Nghệ nhân',
      'Xưởng',
      'Được mời',
      'Chào giá',
      'Từ chối',
      'Trúng đơn',
      'Doanh thu đã giao (đồng)',
    ],
    ...stats.topArtisans.map((a) => [
      a.name,
      a.workshop ?? '',
      a.invited,
      a.offered,
      a.declined,
      a.won,
      a.value,
    ]),
  ]
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  // BOM để Excel đọc đúng tiếng Việt có dấu.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `vcraft-bao-cao-${stats.range}-${stats.today}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
