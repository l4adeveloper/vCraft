import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import {
  getArtisanBatches,
  getArtisanProducts,
  getPublicArtisanProduct,
  getPublicArtisanProducts,
  getPublicBatch,
  getWorkshopProfile,
} from './artisan-store'
import { repositories } from './repositories'
import { DEFAULT_RANGE, isStatRange } from '#/lib/admin-stats'
import { ARTISAN_TABS } from '#/lib/artisan-stats'
import { readProductCatalogSearch } from '#/lib/catalog'
import { getArtisanStats } from './artisan-stats'
import { currentAccount } from './auth'
import { getArtisanNotices } from './community-store'
import { getArtisanRetailOrders } from './retail-orders'
import { record } from './http'
import type { ArtisanTab } from '#/lib/artisan-stats'
import type { StatRange } from '#/lib/admin-stats'
import type { ProductCatalogSearch } from '#/lib/catalog'
import { getArtisanInvitations, getArtisanQuotes } from './quotes'

function readArtisanQuery(input: unknown): {
  tab: ArtisanTab
  range: StatRange
} {
  const value = record(input) ? input : {}
  return {
    tab:
      typeof value.tab === 'string' && Object.hasOwn(ARTISAN_TABS, value.tab)
        ? (value.tab as ArtisanTab)
        : 'overview',
    range: isStatRange(value.range) ? value.range : DEFAULT_RANGE,
  }
}

export const getArtisanDashboard = createServerFn()
  .validator(readArtisanQuery)
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const account = await currentAccount()
    if (account?.role !== 'artisan') return { role: account?.role ?? null }
    if (account.artisanStatus !== 'approved')
      return {
        role: 'artisan' as const,
        account,
        profile: null,
        products: [],
        batches: [],
        quotes: [],
        invitations: [],
        stats: null,
        notices: [],
        retailOrders: [],
      }
    const [profile, invitations, retailOrders] = await Promise.all([
      getWorkshopProfile(account.email),
      getArtisanInvitations(account.email),
      getArtisanRetailOrders(account.email),
    ])
    const [products, batches, quotes, stats, notices] = await Promise.all([
      profile ? getArtisanProducts(profile.id) : [],
      profile ? getArtisanBatches(profile.id) : [],
      profile ? getArtisanQuotes(profile.id) : [],
      data.tab === 'overview'
        ? getArtisanStats(account.email, profile?.id ?? null, data.range)
        : null,
      data.tab === 'overview' ? getArtisanNotices(account.email) : [],
    ])
    return {
      role: 'artisan' as const,
      account,
      profile,
      products,
      batches,
      quotes,
      invitations,
      stats,
      notices,
      retailOrders,
    }
  })

export const listPublishedProducts = createServerFn()
  .validator((input: ProductCatalogSearch) =>
    readProductCatalogSearch(record(input) ? input : {}),
  )
  .handler(({ data }) => getPublicArtisanProducts(data))

export const readPublishedProduct = createServerFn()
  .validator((id: string) => (typeof id === 'string' ? id : ''))
  .handler(({ data }) => getPublicArtisanProduct(data))

/** Trang truy xuất nguồn gốc mở từ mã QR của lô. */
export const readPublicBatch = createServerFn()
  .validator((code: string) => (typeof code === 'string' ? code : ''))
  .handler(({ data }) => getPublicBatch(data))

/** Danh bạ các hộ làm nghề đang hiện công khai. */
export const listPublicWorkshops = createServerFn()
  .validator((type: string | undefined) =>
    typeof type === 'string' && type.trim() && type.length <= 40
      ? type.trim()
      : undefined,
  )
  .handler(({ data }) => repositories().workshops.listPublic(data))

/** Trang riêng của một hộ. */
export const readPublicWorkshop = createServerFn()
  .validator((id: string) => (typeof id === 'string' ? id : ''))
  .handler(({ data }) => repositories().workshops.findPublic(data))
